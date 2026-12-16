import { policyEngine } from "@/core/governance/PolicyEngine";

export type DecisionContext = {
  connector: string;
  action: string;
  payload?: unknown;
};

export type DecisionResult = {
  allow: boolean;
  reason?: string;
  actionId?: string;
};

export class DecisionEngine {
  async evaluate(ctx: DecisionContext): Promise<DecisionResult> {
    const policy = policyEngine.evaluate(ctx);
    if (!policy.allow) {
      return { allow: false, reason: policy.reason, actionId: policy.action?.id };
    }

    return {
      allow: true,
      reason: policy.reason,
      actionId: policy.action.id,
    };
  }
}

export const decisionEngine = new DecisionEngine();
