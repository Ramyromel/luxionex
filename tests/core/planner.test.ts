import { Planner } from "@/core/planner/Planner";

describe("Planner", () => {
  const planner = new Planner();

  it("rejects empty, oversized, and malformed planner input", () => {
    expect(() => planner.plan({ goal: "" })).toThrow();
    expect(() => planner.plan({ goal: "x".repeat(1001) })).toThrow();
    expect(() => planner.plan({
      goal: "valid",
      context: [] as unknown as Record<string, unknown>,
    })).toThrow();
  });

  it("does not allow context to override the requested OpenAI message", () => {
    const plan = planner.plan({
      goal: "ask openai about a security review",
      context: { message: "override", model: "gpt-4o-mini", apiKey: "never-forward" },
    });
    expect(plan.steps[0].payload).toEqual({
      model: "gpt-4o-mini",
      message: "ask openai about a security review",
    });
  });

  it("returns a plan with an id and goal", () => {
    const plan = planner.plan({ goal: "test goal" });
    expect(plan.id).toBeTruthy();
    expect(plan.goal).toBe("test goal");
    expect(plan.steps.length).toBeGreaterThan(0);
  });

  it("routes github goals to github connector", () => {
    const plan = planner.plan({ goal: "list github issues" });
    expect(plan.steps[0].connector).toBe("github");
  });

  it("routes binance goals to binance connector", () => {
    const plan = planner.plan({ goal: "get binance market price" });
    expect(plan.steps[0].connector).toBe("binance");
  });

  it("routes openai/chat goals to openai connector", () => {
    const plan = planner.plan({ goal: "ask openai about weather" });
    expect(plan.steps[0].connector).toBe("openai");
  });

  it("falls back to executive connector for unknown goals", () => {
    const plan = planner.plan({ goal: "do something unrecognized" });
    expect(plan.steps[0].connector).toBe("executive");
  });
});
