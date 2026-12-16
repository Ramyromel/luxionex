import { describe, expect, it } from "vitest";
import { ExecutiveAgent, executiveAgent } from "@/core/agents/executive";

describe("ExecutiveAgent", () => {
  it("does not dispatch to connectors before governance integration", async () => {
    await expect(new ExecutiveAgent().execute("github.repo", {})).resolves.toEqual({
      ok: false,
      executed: false,
      error: "EXECUTION_NOT_IMPLEMENTED",
    });
  });

  it("does not expose a false-success singleton", async () => {
    await expect(executiveAgent.execute("github.createIssue", {})).resolves.toMatchObject({
      ok: false,
      executed: false,
      error: "EXECUTION_NOT_IMPLEMENTED",
    });
  });
});
