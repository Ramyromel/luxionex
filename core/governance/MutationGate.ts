import type { ActionDefinition } from "@/core/governance/ActionRegistry";

/**
 * Capability gate for the not-yet-integrated Identity → Approval → Evidence
 * path. This constant is intentionally immutable and false in this release.
 */
export const MUTATION_EXECUTION_ENABLED = false as const;

export type MutationGateResult =
  | { allowed: true }
  | {
      allowed: false;
      stage: "identity" | "approval" | "evidence" | "execution";
      reason: string;
    };

export function evaluateMutationGate(
  action: ActionDefinition,
  context: {
    verifiedIdentity: boolean;
    validApproval: boolean;
    durableEvidenceAvailable: boolean;
  }
): MutationGateResult {
  if (action.executionMode !== "mutating") return { allowed: true };

  if (!MUTATION_EXECUTION_ENABLED) {
    return {
      allowed: false,
      stage: "execution",
      reason: "MUTATING_EXECUTION_DISABLED",
    };
  }
  if (action.requiresIdentity && !context.verifiedIdentity) {
    return { allowed: false, stage: "identity", reason: "IDENTITY_NOT_VERIFIED" };
  }
  if (action.requiresApproval && !context.validApproval) {
    return { allowed: false, stage: "approval", reason: "APPROVAL_NOT_VALID" };
  }
  if (action.requiresDurableEvidence && !context.durableEvidenceAvailable) {
    return { allowed: false, stage: "evidence", reason: "DURABLE_EVIDENCE_UNAVAILABLE" };
  }
  return { allowed: true };
}
