import { logger } from "@/core/logger";

export type PlanStep = {
  id: string;
  type: string;
  connector: string;
  action: string;
  payload?: unknown;
  dependsOn?: string[];
};

export type Plan = {
  id: string;
  goal: string;
  steps: PlanStep[];
  createdAt: number;
};

export type PlanInput = {
  goal: string;
  context?: Record<string, unknown>;
};

const log = logger.child("Planner");
const MAX_GOAL_LENGTH = 1000;

export class Planner {
  plan(input: PlanInput): Plan {
    if (
      !input ||
      typeof input.goal !== "string" ||
      input.goal.trim().length === 0 ||
      input.goal.length > MAX_GOAL_LENGTH ||
      (input.context !== undefined &&
        (typeof input.context !== "object" ||
          input.context === null ||
          Array.isArray(input.context)))
    ) {
      throw new Error("Invalid planner input.");
    }

    const { goal, context } = input;

    // Never log user goals or context: either may contain prompts, credentials, or personal data.
    log.info("Planning request", {
      goalLength: goal.length,
      contextFieldCount: context ? Object.keys(context).length : 0,
    });

    const steps = this.decompose(goal, context);

    const plan: Plan = {
      id: crypto.randomUUID(),
      goal,
      steps,
      createdAt: Date.now(),
    };

    log.debug("Plan created", { planId: plan.id, stepCount: steps.length });
    return plan;
  }

  private decompose(goal: string, context?: Record<string, unknown>): PlanStep[] {
    const lower = goal.toLowerCase();

    if (lower.includes("github") || lower.includes("issue")) {
      return [{
        id: crypto.randomUUID(),
        type: "github.issues",
        connector: "github",
        action: "issues",
        payload: undefined,
      }];
    }

    if (lower.includes("binance") || lower.includes("market") || lower.includes("price")) {
      return [{
        id: crypto.randomUUID(),
        type: "binance.ticker",
        connector: "binance",
        action: "ticker",
        payload: { symbol: context?.symbol },
      }];
    }

    if (lower.includes("chat") || lower.includes("openai") || lower.includes("ask")) {
      return [{
        id: crypto.randomUUID(),
        type: "openai.chat",
        connector: "openai",
        action: "chat",
        payload: {
          ...(typeof context?.model === "string" ? { model: context.model } : {}),
          message: goal,
        },
      }];
    }

    return [{
      id: crypto.randomUUID(),
      type: "agent.execute",
      connector: "executive",
      action: "execute",
      payload: { goal, ...context },
    }];
  }
}

export const planner = new Planner();
