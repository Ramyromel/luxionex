import { canonicalJson, sha256 } from "@/core/governance/Canonical";
import { IdentityVerifier } from "@/core/governance/IdentityVerifier";
import { ApprovalVerifier } from "@/core/governance/ApprovalVerifier";
import type {
  ExecutionAuthorization,
  GovernanceRequest,
  GovernanceStore,
} from "@/core/governance/GovernanceTypes";
import type { ActionDefinition } from "@/core/governance/ActionRegistry";
import { MUTATION_EXECUTION_ENABLED } from "@/core/governance/MutationGate";
import { policyEngine } from "@/core/governance/PolicyEngine";

export type PreparedExecution = Readonly<{
  request: GovernanceRequest;
  actorId: string;
  payloadDigest: string;
  intentEvidenceId: string;
}>;

export class GovernanceCoordinator {
  private readonly identityVerifier: IdentityVerifier;
  private readonly approvalVerifier: ApprovalVerifier;

  constructor(private readonly store: GovernanceStore) {
    this.identityVerifier = new IdentityVerifier(store);
    this.approvalVerifier = new ApprovalVerifier(store);
  }

  async prepare(
    action: ActionDefinition,
    request: GovernanceRequest,
    authorization: ExecutionAuthorization
  ): Promise<PreparedExecution> {
    if (action.executionMode !== "mutating" || !action.enabled) {
      throw new Error("ACTION_NOT_MUTATING_AND_ENABLED");
    }
    if (
      action.id !== request.actionId ||
      typeof request.requestId !== "string" ||
      request.requestId.length > 128 ||
      typeof request.resource !== "string" ||
      request.resource.length === 0 ||
      request.resource.length > 512 ||
      typeof request.policyVersion !== "string" ||
      request.policyVersion.length === 0 ||
      request.policyVersion.length > 64
    ) {
      throw new Error("GOVERNANCE_REQUEST_MISMATCH");
    }

    const policy = policyEngine.evaluateForGovernance({
      connector: action.connector,
      action: action.action,
      payload: request.payload,
    });
    if (!policy.allow) {
      throw new Error(policy.reason);
    }

    const payloadDigest = sha256(canonicalJson(request.payload));
    const identity = await this.identityVerifier.verify(
      authorization.identity,
      request,
      payloadDigest
    );
    const verifiedApproval = await this.approvalVerifier.verify(
      authorization.approval.approvalId,
      request,
      payloadDigest
    );

    // Keep the hard release switch after verification but before any durable
    // consumption. A disabled release must not burn a valid approval or nonce.
    if (!MUTATION_EXECUTION_ENABLED) {
      throw new Error("MUTATING_EXECUTION_DISABLED");
    }

    // The store consumes the identity nonce and approval and appends the
    // execution-intent evidence in one database transaction.
    const prepared = await this.store.prepareExecution({
      request,
      actorId: identity.actor.actorId,
      identityKeyId: identity.actor.keyId,
      identityNonce: identity.nonce,
      approvalId: authorization.approval.approvalId,
      approverKeyId: verifiedApproval.approver.keyId,
      payloadDigest,
    });

    return {
      request,
      actorId: identity.actor.actorId,
      payloadDigest,
      intentEvidenceId: prepared.evidenceId,
    };
  }

  async recordOutcome(
    prepared: PreparedExecution,
    outcome: "succeeded" | "failed" | "indeterminate",
    result?: unknown,
    errorCode?: string
  ): Promise<{ evidenceId: string }> {
    const resultDigest = result === undefined
      ? undefined
      : sha256(canonicalJson(result));

    return this.store.appendOutcome({
      requestId: prepared.request.requestId,
      actorId: prepared.actorId,
      actionId: prepared.request.actionId,
      resource: prepared.request.resource,
      payloadDigest: prepared.payloadDigest,
      intentEvidenceId: prepared.intentEvidenceId,
      outcome,
      ...(resultDigest ? { resultDigest } : {}),
      ...(errorCode ? { errorCode } : {}),
    });
  }
}
