export type DecisionInput = {
  type: string;
  payload?: unknown;
};

type Decision =
  | {
      allowed: false;
      stage: "decision_engine";
      reason: string;
    }
  | {
      allowed: true;
      stage: "route";
      route: "github.repo" | "github.createIssue";
      payload?: { title: string; body?: string };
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

    if (input.type === "github.repo") {
      if (input.payload !== undefined && input.payload !== null) {
        return {
          allowed: false,
          stage: "decision_engine",
          reason: "This action does not accept a payload",
        };
      }

      return {
        allowed: true,
        stage: "route",
        route: "github.repo",
      };
    }

    return {
      allowed: false,
      stage: "decision_engine",
      reason: "Unknown or disallowed operation",
    };
  }
}

export const decisionEngine = new DecisionEngine();
