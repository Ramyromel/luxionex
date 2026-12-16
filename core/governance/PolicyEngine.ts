import {
  getActionDefinition,
  type ActionDefinition,
} from "@/core/governance/ActionRegistry";
import { evaluateMutationGate } from "@/core/governance/MutationGate";

export type PolicyInput = {
  connector: string;
  action: string;
  payload?: unknown;
};

export type PolicyDecision =
  | {
      allow: true;
      action: ActionDefinition;
      reason: "READ_ONLY_ACTION_ALLOWED";
    }
  | {
      allow: false;
      action?: ActionDefinition;
      reason: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validatePayload(operation: string, payload: unknown): string | undefined {
  switch (operation) {
    case "github.repo":
    case "github.issues":
    case "openai.models":
      return payload === undefined || payload === null
        ? undefined
        : "PAYLOAD_NOT_ALLOWED";

    case "openai.chat": {
      if (!isRecord(payload)) return "INVALID_PAYLOAD";
      const { message, model } = payload;
      if (
        typeof message !== "string" ||
        message.trim().length === 0 ||
        message.length > 12000 ||
        (model !== undefined &&
          (typeof model !== "string" || !/^[A-Za-z0-9._-]{1,80}$/.test(model)))
      ) {
        return "INVALID_PAYLOAD";
      }
      return undefined;
    }

    case "binance.ticker": {
      if (!isRecord(payload)) return "INVALID_PAYLOAD";
      return typeof payload.symbol === "string" &&
        /^[A-Z0-9]{2,20}$/.test(payload.symbol)
        ? undefined
        : "INVALID_PAYLOAD";
    }

    default:
      return "UNKNOWN_ACTION";
  }
}

export class PolicyEngine {
  evaluate(input: PolicyInput): PolicyDecision {
    if (
      !input ||
      typeof input.connector !== "string" ||
      typeof input.action !== "string" ||
      input.connector.length === 0 ||
      input.connector.length > 64 ||
      input.action.length === 0 ||
      input.action.length > 64
    ) {
      return { allow: false, reason: "INVALID_ACTION_CONTEXT" };
    }

    const action = getActionDefinition(input.connector, input.action);
    if (!action) return { allow: false, reason: "ACTION_NOT_REGISTERED" };
    // Mutating capabilities are rejected by the immutable execution gate even
    // while their registry record is disabled. This keeps the reason explicit.
    // Identity, approval, and durable-evidence gates are mandatory for mutations.
    // The immutable release switch remains false, so no mutating action can pass.
    const mutationGate = evaluateMutationGate(action, {
      verifiedIdentity: false,
      validApproval: false,
      durableEvidenceAvailable: false,
    });
    if (!mutationGate.allowed) {
      return { allow: false, action, reason: mutationGate.reason };
    }
    if (!action.enabled) return { allow: false, action, reason: "ACTION_DISABLED" };

    const invalidPayload = validatePayload(action.id, input.payload);
    if (invalidPayload) {
      return { allow: false, action, reason: invalidPayload };
    }

    return { allow: true, action, reason: "READ_ONLY_ACTION_ALLOWED" };
  }
}

export const policyEngine = new PolicyEngine();
