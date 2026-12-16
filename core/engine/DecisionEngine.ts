import { getApiActionDefinition } from "@/core/governance/ActionRegistry";
import { policyEngine } from "@/core/governance/PolicyEngine";

export type DecisionInput = {
  type: string;
  payload?: unknown;
};

export type Decision =
  | {
      allowed: false;
      stage: "decision_engine" | "policy";
      reason: string;
    }
  | {
      allowed: true;
      stage: "route";
      route: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class DecisionEngine {
  decide(input: unknown): Decision {
    if (!isRecord(input) || typeof input.type !== "string") {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: "Invalid request shape",
      };
    }

    const definition = getApiActionDefinition(input.type);
    if (!definition) {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: "Unknown or non-API action",
      };
    }

    const policy = policyEngine.evaluate({
      connector: definition.connector,
      action: definition.action,
      payload: input.payload,
    });

    if (!policy.allow) {
      return {
        allowed: false,
        stage: "policy",
        reason: policy.reason,
      };
    }

    return {
      allowed: true,
      stage: "route",
      route: definition.id,
    };
  }
}

export const decisionEngine = new DecisionEngine();
