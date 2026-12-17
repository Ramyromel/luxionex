import { getApiActionDefinition } from "@/core/governance/ActionRegistry";
import { policyEngine } from "@/core/governance/PolicyEngine";

export type DecisionInput = { type: string; payload?: unknown };
export type Decision =
  | { allowed: false; stage: "decision_engine" | "policy"; reason: string }
  | { allowed: true; stage: "route"; route: string; payload?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class DecisionEngine {
  decide(input: unknown): Decision {
    if (!isRecord(input) || typeof input.type !== "string" ||
        Object.keys(input).some((key) => key !== "type" && key !== "payload")) {
      return { allowed: false, stage: "decision_engine", reason: "INVALID_REQUEST_SHAPE" };
    }

    const definition = getApiActionDefinition(input.type);
    if (!definition) {
      return { allowed: false, stage: "decision_engine", reason: "UNKNOWN_OR_NON_API_ACTION" };
    }

    const policy = policyEngine.evaluate({
      connector: definition.connector,
      action: definition.action,
      payload: input.payload,
    });
    if (!policy.allow) {
      return { allowed: false, stage: "policy", reason: policy.reason };
    }
    if (policy.action.id !== definition.id) {
      return { allowed: false, stage: "policy", reason: "POLICY_DECISION_BINDING_MISMATCH" };
    }

    return {
      allowed: true,
      stage: "route",
      route: definition.id,
      payload: input.payload,
    };
  }
}

export const decisionEngine = new DecisionEngine();
