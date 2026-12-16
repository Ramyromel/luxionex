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

    if (input.type === "github.createIssue") {
      const payload = input.payload;
      if (!isRecord(payload)) {
        return {
          allowed: false,
          stage: "decision_engine",
          reason: "Invalid issue payload",
        };
      }

      const title = payload.title;
      const body = payload.body;

      if (
        typeof title !== "string" ||
        title.trim().length === 0 ||
        title.trim().length > 256 ||
        (body !== undefined &&
          (typeof body !== "string" || body.length > 10000))
      ) {
        return {
          allowed: false,
          stage: "decision_engine",
          reason: "Invalid issue title or body",
        };
      }

      return {
        allowed: true,
        stage: "route",
        route: "github.createIssue",
        payload: {
          title: title.trim(),
          ...(typeof body === "string" ? { body } : {}),
        },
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
