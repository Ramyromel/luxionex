import type { ActionDefinition } from "@/core/governance/ActionRegistry";

/** Mutations remain disabled until identity, approval, and durable evidence are integrated. */
export const MUTATION_EXECUTION_ENABLED = false as const;

export function evaluateMutationGate(
  action: ActionDefinition,
  context: { verifiedIdentity: boolean; validApproval: boolean; durableEvidenceAvailable: boolean }
): { allowed: true } | { allowed: false; reason: string } {
  if (action.executionMode !== "mutating") return { allowed: true };
  if (!MUTATION_EXECUTION_ENABLED) return { allowed: false, reason: "MUTATING_EXECUTION_DISABLED" };
  if (action.requiresIdentity && !context.verifiedIdentity) return { allowed: false, reason: "IDENTITY_NOT_VERIFIED" };
  if (action.requiresApproval && !context.validApproval) return { allowed: false, reason: "APPROVAL_NOT_VALID" };
  if (action.requiresDurableEvidence && !context.durableEvidenceAvailable) return { allowed: false, reason: "DURABLE_EVIDENCE_UNAVAILABLE" };
  return { allowed: true };
}
