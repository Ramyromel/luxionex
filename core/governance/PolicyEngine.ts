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

    case "github.createIssue": {
      if (!isRecord(payload)) return "INVALID_PAYLOAD";
      const keys = Object.keys(payload);
      if (
        keys.some((key) => key !== "title" && key !== "body") ||
        typeof payload.title !== "string" ||
        payload.title.trim().length === 0 ||
        payload.title.length > 200 ||
        (payload.body !== undefined &&
          (typeof payload.body !== "string" || payload.body.length > 10000))
      ) {
        return "INVALID_PAYLOAD";
      }
      return undefined;
    }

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
  private evaluateRegisteredAction(input: PolicyInput): PolicyDecision {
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
    if (!action.enabled) return { allow: false, action, reason: "ACTION_DISABLED" };

    const invalidPayload = validatePayload(action.id, input.payload);
    if (invalidPayload) {
      return { allow: false, action, reason: invalidPayload };
    }

    return { allow: true, action, reason: "READ_ONLY_ACTION_ALLOWED" };
  }

  /**
   * Performs registry, enablement, and payload checks for the governance
   * coordinator without opening the mutation release gate.
   */
  evaluateForGovernance(input: PolicyInput): PolicyDecision {
    return this.evaluateRegisteredAction(input);
  }

  evaluate(input: PolicyInput): PolicyDecision {
    const base = this.evaluateRegisteredAction(input);
    if (!base.allow) return base;

    const mutationGate = evaluateMutationGate(base.action, {
      verifiedIdentity: false,
      validApproval: false,
      durableEvidenceAvailable: false,
    });
    if (!mutationGate.allowed) {
      return { allow: false, action: base.action, reason: mutationGate.reason };
    }
    return base;
  }}

export const policyEngine = new PolicyEngine();
