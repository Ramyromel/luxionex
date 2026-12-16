import { createHash, randomUUID } from "node:crypto";
import { canonicalJson } from "@/core/governance/Canonical";
const MAX_EVIDENCE_VERIFY_ROWS = 100_000;

import type {
  ActorRecord,
  ApprovalRecord,
  EvidenceOutcome,
  ExecutionIntent,
  GovernanceStore,
} from "@/core/governance/GovernanceTypes";

export interface NeonSqlClient {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<T[]>;
}

type EvidenceHead = { last_hash: string };
type IdRow = { evidence_id: string };
type ActorRow = {
  actor_id: string;
  key_id: string;
  public_key_pem: string;
  status: ActorRecord["status"];
  roles: string[];
  scopes: string[];
};
type ApprovalRow = {
  approval_id: string;
  approver_actor_id: string;
  approver_key_id: string;
  request_id: string;
  action_id: string;
  resource: string;
  payload_digest: string;
  policy_version: string;
  nonce: string;
  expires_at: string | number;
  signature: string;
  consumed_at: string | number | null;
};

function hashEvidence(previousHash: string, event: Record<string, unknown>): string {
  return createHash("sha256")
    .update(previousHash, "utf8")
    .update("\n", "utf8")
    .update(canonicalJson(event), "utf8")
    .digest("hex");
}

export class NeonGovernanceStore implements GovernanceStore {
  constructor(private readonly sql: NeonSqlClient) {}

  async verifyEvidenceChain(): Promise<{ valid: boolean; entries: number }> {
    type EvidenceRow = {
      previous_hash: string;
      entry_hash: string;
      event: Record<string, unknown> | string;
    };
    const [entries, heads] = await Promise.all([
      this.sql.query<EvidenceRow>(
        `SELECT previous_hash, entry_hash, event FROM governance_evidence ORDER BY seq ASC LIMIT ${MAX_EVIDENCE_VERIFY_ROWS + 1}`,
        []
      ),
      this.sql.query<EvidenceHead>(
        "SELECT last_hash FROM governance_evidence_head WHERE singleton = TRUE",
        []
      ),
    ]);
    if (!heads[0]) throw new Error("EVIDENCE_HEAD_UNAVAILABLE");
    if (entries.length > MAX_EVIDENCE_VERIFY_ROWS) {
      throw new Error("EVIDENCE_CHAIN_VERIFICATION_LIMIT_EXCEEDED");
    }

    let previousHash = "0".repeat(64);
    for (const row of entries) {
      if (row.previous_hash !== previousHash) return { valid: false, entries: entries.length };
      const event = typeof row.event === "string" ? JSON.parse(row.event) as Record<string, unknown> : row.event;
      const expectedHash = hashEvidence(previousHash, event);
      if (expectedHash !== row.entry_hash) return { valid: false, entries: entries.length };
      previousHash = row.entry_hash;
    }

    return {
      valid: previousHash === heads[0].last_hash,
      entries: entries.length,
    };
  }

  async getActor(actorId: string): Promise<ActorRecord | null> {
    const rows = await this.sql.query<ActorRow>(
      "SELECT actor_id, key_id, public_key_pem, status, roles, scopes FROM governance_actors WHERE actor_id = $1 LIMIT 1",
      [actorId]
    );
    const row = rows[0];
    return row ? {
      actorId: row.actor_id,
      keyId: row.key_id,
      publicKeyPem: row.public_key_pem,
      status: row.status,
      roles: row.roles ?? [],
      scopes: row.scopes ?? [],
    } : null;
  }

  async getApproval(approvalId: string): Promise<ApprovalRecord | null> {
    const rows = await this.sql.query<ApprovalRow>(
      "SELECT approval_id, approver_actor_id, approver_key_id, request_id, action_id, resource, payload_digest, policy_version, nonce, expires_at, signature, consumed_at FROM governance_approvals WHERE approval_id = $1 LIMIT 1",
      [approvalId]
    );
    const row = rows[0];
    return row ? {
      approvalId: row.approval_id,
      approverActorId: row.approver_actor_id,
      approverKeyId: row.approver_key_id,
      requestId: row.request_id,
      actionId: row.action_id,
      resource: row.resource,
      payloadDigest: row.payload_digest,
      policyVersion: row.policy_version,
      nonce: row.nonce,
      expiresAt: new Date(row.expires_at).getTime(),
      signature: row.signature,
      consumedAt: row.consumed_at === null ? null : new Date(row.consumed_at).getTime(),
    } : null;
  }

  private async append(
    eventType: string,
    requestId: string,
    actorId: string,
    actionId: string,
    resource: string,
    payloadDigest: string,
    event: Record<string, unknown>,
    prepare?: ExecutionIntent
  ): Promise<{ evidenceId: string }> {
    // A conflicting head rolls back the intent, nonce and approval consumption
    // in the stored-function transaction. This request fails closed; it does
    // not retry the connector or silently skip the conflicting ledger entry.
    const heads = await this.sql.query<EvidenceHead>(
      "SELECT last_hash FROM governance_evidence_head WHERE singleton = TRUE",
      []
    );
    if (!heads[0]) throw new Error("EVIDENCE_HEAD_UNAVAILABLE");

    const previousHash = heads[0].last_hash;
    const evidenceId = randomUUID();
    const entryHash = hashEvidence(previousHash, event);

    const rows = prepare
      ? await this.sql.query<IdRow>(
          "SELECT prepare_governed_execution($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) AS evidence_id",
          [
            prepare.actorId,
            prepare.identityKeyId,
            prepare.identityNonce,
            prepare.request.requestId,
            prepare.approvalId,
            prepare.request.actionId,
            prepare.request.resource,
            prepare.payloadDigest,
            prepare.request.policyVersion,
            prepare.approverKeyId,
            evidenceId,
            previousHash,
            entryHash,
            JSON.stringify(event),
          ]
        )
      : await this.sql.query<IdRow>(
          "SELECT append_governance_evidence($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS evidence_id",
          [
            evidenceId,
            eventType,
            requestId,
            actorId,
            actionId,
            resource,
            payloadDigest,
            previousHash,
            entryHash,
            JSON.stringify(event),
          ]
        );

    if (!rows[0]?.evidence_id) throw new Error("EVIDENCE_APPEND_FAILED");
    return { evidenceId: rows[0].evidence_id };
  }

  prepareExecution(intent: ExecutionIntent): Promise<{ evidenceId: string }> {
    const event = {
      type: "execution.intent",
      requestId: intent.request.requestId,
      actorId: intent.actorId,
      actionId: intent.request.actionId,
      resource: intent.request.resource,
      payloadDigest: intent.payloadDigest,
      policyVersion: intent.request.policyVersion,
      approvalId: intent.approvalId,
      identityNonce: intent.identityNonce,
    };
    return this.append(
      "execution.intent",
      intent.request.requestId,
      intent.actorId,
      intent.request.actionId,
      intent.request.resource,
      intent.payloadDigest,
      event,
      intent
    );
  }

  appendOutcome(outcome: EvidenceOutcome): Promise<{ evidenceId: string }> {
    const event = { type: "execution.outcome", ...outcome };
    return this.append(
      "execution.outcome",
      outcome.requestId,
      outcome.actorId,
      outcome.actionId,
      outcome.resource,
      outcome.payloadDigest,
      event
    );
  }
}
