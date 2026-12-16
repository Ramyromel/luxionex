export type DecisionInput = {
  type: unknown;
  payload?: unknown;
};

export type DecisionResult =
  | { allowed: true; stage: "route"; route: "github.repo" }
  | { allowed: false; stage: "decision_engine"; reason: string };

const READ_ONLY_ROUTES = new Map<string, "github.repo">([
  ["github.repo", "github.repo"],
]);

export const decisionEngine = {
  decide(input: unknown): DecisionResult {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: "Invalid request",
      };
    }

    const record = input as Record<string, unknown>;
    if (Object.getPrototypeOf(record) !== Object.prototype) {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: "Invalid request prototype",
      };
    }

    if (!Object.hasOwn(record, "type") || typeof record.type !== "string") {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: "Invalid request type",
      };
    }

    const route = READ_ONLY_ROUTES.get(record.type);
    if (!route) {
      return {
        allowed: false,
        stage: "decision_engine",
        reason: record.type === "github.createIssue"
          ? "Mutating action requires an approval workflow"
          : "Unknown type",
      };
    }

    return { allowed: true, stage: "route", route };
  },
};
