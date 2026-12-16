export type DecisionContext = {
  connector: string;
  action: string;
  payload?: unknown;
};

export type DecisionResult = {
  allow: boolean;
  reason?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validIssuePayload(payload: unknown): boolean {
  if (!isRecord(payload)) return false;

  return (
    typeof payload.title === "string" &&
    payload.title.trim().length > 0 &&
    payload.title.trim().length <= 256 &&
    (payload.body === undefined ||
      (typeof payload.body === "string" && payload.body.length <= 10000))
  );
}

export class DecisionEngine {
  async evaluate(ctx: DecisionContext): Promise<DecisionResult> {
    if (
      !ctx ||
      typeof ctx.connector !== "string" ||
      typeof ctx.action !== "string" ||
      !ctx.connector ||
      !ctx.action
    ) {
      return { allow: false, reason: "Invalid execution context" };
    }

    const operation = `${ctx.connector}.${ctx.action}`;

    switch (operation) {
      case "github.repo":
      case "github.issues":
      case "openai.models":
        return ctx.payload === undefined || ctx.payload === null
          ? { allow: true }
          : { allow: false, reason: "This operation does not accept a payload" };

      case "github.createIssue":
        return validIssuePayload(ctx.payload)
          ? { allow: true }
          : { allow: false, reason: "Invalid GitHub issue payload" };

      case "openai.chat": {
        if (!isRecord(ctx.payload)) {
          return { allow: false, reason: "Invalid OpenAI payload" };
        }
        const message = ctx.payload.message;
        const model = ctx.payload.model;
        if (
          typeof message !== "string" ||
          message.trim().length === 0 ||
          message.length > 12000 ||
          (model !== undefined &&
            (typeof model !== "string" || !/^[A-Za-z0-9._-]{1,80}$/.test(model)))
        ) {
          return { allow: false, reason: "Invalid OpenAI chat input" };
        }
        return { allow: true };
      }

      case "binance.ticker": {
        if (!isRecord(ctx.payload)) {
          return { allow: false, reason: "Invalid Binance ticker payload" };
        }
        const symbol = ctx.payload.symbol;
        if (typeof symbol !== "string" || !/^[A-Z0-9]{2,20}$/.test(symbol)) {
          return { allow: false, reason: "Invalid Binance symbol" };
        }
        return { allow: true };
      }

      default:
        return { allow: false, reason: "Operation is not allowlisted" };
    }
  }
}

export const decisionEngine = new DecisionEngine();
