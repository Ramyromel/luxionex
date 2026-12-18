import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { canonicalJson } from "@/core/governance/Canonical";
import { NeonGovernanceStore, type NeonSqlClient } from "@/core/governance/NeonGovernanceStore";

const ZERO = "0".repeat(64);
const metadata = { eventType: "execution.intent", requestId: "r-1", actorId: "a-1", actionId: "github.repo", resource: "repo:owner/name", payloadDigest: "a".repeat(64) };
const event = { type: metadata.eventType, requestId: metadata.requestId, actorId: metadata.actorId, actionId: metadata.actionId, resource: metadata.resource, payloadDigest: metadata.payloadDigest };
function hash(previousHash: string, meta = metadata, value = event): string {
  return createHash("sha256").update(previousHash).update("\n").update(canonicalJson({ metadata: meta, event: value })).digest("hex");
}
function evidenceRow(overrides: Record<string, unknown> = {}) {
  return { previous_hash: ZERO, entry_hash: hash(ZERO), hash_version: 2, event, event_type: metadata.eventType,
    request_id: metadata.requestId, actor_id: metadata.actorId, action_id: metadata.actionId,
    resource: metadata.resource, payload_digest: metadata.payloadDigest, ...overrides };
}
function sqlForVerification(row: Record<string, unknown>, head = String(row.entry_hash)): NeonSqlClient {
  return { query: async <T extends Record<string, unknown>>(statement: string): Promise<T[]> =>
    (statement.includes("governance_evidence_head") ? [{ last_hash: head }] : [row]) as unknown as T[] };
}

describe("Neon governance evidence adapter", () => {
  it("verifies the hash chain including every denormalized evidence column", async () => {
    const result = await new NeonGovernanceStore(sqlForVerification(evidenceRow())).verifyEvidenceChain();
    expect(result).toEqual({ valid: true, entries: 1 });
  });

  it.each(["request_id", "actor_id", "action_id", "resource", "payload_digest", "event_type"])(
    "detects tampering in the %s metadata column", async (column) => {
      const changed = { ...evidenceRow(), [column]: "tampered-value" };
      const result = await new NeonGovernanceStore(sqlForVerification(changed)).verifyEvidenceChain();
      expect(result).toEqual({ valid: false, entries: 1 });
    });

  it("continues to verify legacy version-1 entries during the additive migration", async () => {
    const legacyHash = createHash("sha256").update(ZERO).update("\n").update(canonicalJson(event)).digest("hex");
    const legacy = evidenceRow({ hash_version: 1, entry_hash: legacyHash });
    const result = await new NeonGovernanceStore(sqlForVerification(legacy, legacyHash)).verifyEvidenceChain();
    expect(result).toEqual({ valid: true, entries: 1 });
  });

  it("rejects unknown evidence hash versions", async () => {
    const result = await new NeonGovernanceStore(sqlForVerification(evidenceRow({ hash_version: 99 }))).verifyEvidenceChain();
    expect(result).toEqual({ valid: false, entries: 1 });
  });

  it("detects tampering in the event payload", async () => {
    const changedEvent = { ...event, requestId: "attacker-request" };
    const result = await new NeonGovernanceStore(sqlForVerification(evidenceRow({ event: changedEvent }))).verifyEvidenceChain();
    expect(result).toEqual({ valid: false, entries: 1 });
  });

  it("fails closed when the evidence chain exceeds the verification bound", async () => {
    const sql: NeonSqlClient = { query: async <T extends Record<string, unknown>>(statement: string): Promise<T[]> =>
      (statement.includes("governance_evidence_head") ? [{ last_hash: ZERO }] : Array.from({ length: 100_001 }, () => evidenceRow())) as unknown as T[] };
    await expect(new NeonGovernanceStore(sql).verifyEvidenceChain()).rejects.toThrow("EVIDENCE_CHAIN_VERIFICATION_LIMIT_EXCEEDED");
  });

  it("retries an evidence-head race and succeeds with the refreshed head", async () => {
    let headReads = 0;
    const query = vi.fn(async (statement: string, params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void params;
      if (statement.includes("SELECT last_hash")) {
        headReads += 1;
        return [{ last_hash: headReads === 1 ? ZERO : "b".repeat(64) }];
      }
      if (statement.includes("append_governance_evidence")) {
        if (headReads === 1) throw new Error("EVIDENCE_HEAD_CONFLICT");
        return [{ evidence_id: "evidence-2" }];
      }
      return [];
    });
    const store = new NeonGovernanceStore({ query: async <T extends Record<string, unknown>>(s: string, p: unknown[] = []) => query(s, p) as unknown as T[] });
    const result = await store.appendOutcome({ requestId: "r-1", actorId: "a-1", actionId: "github.repo",
      resource: "repo:owner/name", payloadDigest: "a".repeat(64), intentEvidenceId: "intent-1", outcome: "succeeded" });
    expect(result).toEqual({ evidenceId: "evidence-2" });
    expect(headReads).toBe(2);
  });

  it("reports an indeterminate outcome after bounded head-conflict retries", async () => {
    const query = vi.fn(async (statement: string, params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void params;
      if (statement.includes("SELECT last_hash")) return [{ last_hash: ZERO }];
      if (statement.includes("append_governance_evidence")) throw new Error("EVIDENCE_HEAD_CONFLICT");
      return [];
    });
    const store = new NeonGovernanceStore({ query: async <T extends Record<string, unknown>>(s: string, p: unknown[] = []) => query(s, p) as unknown as T[] });
    await expect(store.appendOutcome({ requestId: "r-1", actorId: "a-1", actionId: "github.repo",
      resource: "repo:owner/name", payloadDigest: "a".repeat(64), intentEvidenceId: "intent-1", outcome: "succeeded" }))
      .rejects.toThrow("EVIDENCE_OUTCOME_INDETERMINATE");
    expect(query.mock.calls.filter(([s]) => s.includes("append_governance_evidence"))).toHaveLength(3);
  });

  it("does not retry non-conflict database errors", async () => {
    const query = vi.fn(async (statement: string, params: unknown[] = []): Promise<Record<string, unknown>[]> => {
      void params;
      if (statement.includes("SELECT last_hash")) return [{ last_hash: ZERO }];
      throw new Error("connection unavailable");
    });
    const store = new NeonGovernanceStore({ query: async <T extends Record<string, unknown>>(s: string, p: unknown[] = []) => query(s, p) as unknown as T[] });
    await expect(store.appendOutcome({ requestId: "r-1", actorId: "a-1", actionId: "github.repo",
      resource: "repo:owner/name", payloadDigest: "a".repeat(64), intentEvidenceId: "intent-1", outcome: "failed" }))
      .rejects.toThrow("connection unavailable");
    expect(query.mock.calls.filter(([s]) => s.includes("SELECT last_hash"))).toHaveLength(1);
  });
});
