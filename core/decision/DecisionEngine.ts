import { policyEngine } from "@/core/governance/PolicyEngine";

export type DecisionContext = {
  connector: string;
  action: string;
  payload?: unknown;
};

export type DecisionResult =
  | { allow: true; actionId: string }
  | { allow: false; reason: string };

/**
 * Compatibility facade for older internal callers.
 * PolicyEngine remains the sole source of connector authorization decisions.
 */
export class DecisionEngine {
  async evaluate(ctx: DecisionContext): Promise<DecisionResult> {
    const decision = policyEngine.evaluate(ctx);
    if (!decision.allow) return { allow: false, reason: decision.reason };
    return { allow: true, actionId: decision.action.id };
  }
}

export const decisionEngine = new DecisionEngine();
