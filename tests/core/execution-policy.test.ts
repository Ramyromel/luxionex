import { describe, expect, it } from "vitest";
import { decisionEngine } from "@/core/decision/DecisionEngine";

describe("connector execution policy", () => {
  it("denies every operation that is not explicitly allowlisted", async () => {
    for (const ctx of [
      { connector: "unknown", action: "run" },
      { connector: "github", action: "deleteRepo" },
      { connector: "binance", action: "withdraw" },
      { connector: "executive", action: "execute" },
    ]) {
      await expect(decisionEngine.evaluate(ctx)).resolves.toMatchObject({ allow: false });
    }
  });

  it("validates GitHub issue payloads before allowing execution", async () => {
    await expect(decisionEngine.evaluate({
      connector: "github",
      action: "createIssue",
      payload: { title: ["not", "a", "string"] },
    })).resolves.toMatchObject({ allow: false });
  });

  it("denies GitHub mutations until signed approvals are wired into execution", async () => {
    await expect(decisionEngine.evaluate({
      connector: "github",
      action: "createIssue",
      payload: { title: "valid", body: "description" },
    })).resolves.toMatchObject({ allow: false });
  });

  it("validates OpenAI and Binance inputs", async () => {
    await expect(decisionEngine.evaluate({
      connector: "openai",
      action: "chat",
      payload: { message: "hello" },
    })).resolves.toEqual({ allow: true });

    await expect(decisionEngine.evaluate({
      connector: "openai",
      action: "chat",
      payload: { message: "x".repeat(12001) },
    })).resolves.toMatchObject({ allow: false });

    await expect(decisionEngine.evaluate({
      connector: "binance",
      action: "ticker",
      payload: { symbol: "BTCUSDT" },
    })).resolves.toEqual({ allow: true });

    await expect(decisionEngine.evaluate({
      connector: "binance",
      action: "ticker",
      payload: { symbol: "../../secrets" },
    })).resolves.toMatchObject({ allow: false });
  });
});
