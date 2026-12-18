import { policyEngine } from "@/core/governance/PolicyEngine";

export type DecisionContext = {
  connector: string;
  action: string;
  payload?: unknown;
};

export type DecisionResult =
  | {
      allow: true;
      actionId: string;
    }
  | {
      allow: false;
      reason: string;
    };

export class DecisionEngine {
  async evaluate(ctx: DecisionContext): Promise<DecisionResult> {
    const policy = policyEngine.evaluate(ctx);
    if (!policy.allow) {
      return { allow: false, reason: policy.reason };
    }

    // Bind the authorization result to the exact immutable registry action.
    return { allow: true, actionId: policy.action.id };
  }
}

export const decisionEngine = new DecisionEngine();
