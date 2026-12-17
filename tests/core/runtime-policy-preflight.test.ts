import { afterEach, describe, expect, it, vi } from "vitest";
import { Runtime } from "@/core/runtime/Runtime";
import { planner } from "@/core/planner";
import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";

describe("Runtime policy preflight", () => {
  afterEach(() => vi.restoreAllMocks());

  it("rejects the entire plan before the first connector side effect if any step is denied", async () => {
    const original = connectorRegistry.get("github");
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    connectorRegistry.register(connector);

    const originalPlan = planner.plan.bind(planner);
    vi.spyOn(planner, "plan").mockReturnValue({
      id: "policy-preflight-test",
      goal: "mixed plan",
      createdAt: Date.now(),
      steps: [
        { id: "read", type: "github.issues", connector: "github", action: "issues" },
        { id: "write", type: "github.createIssue", connector: "github", action: "createIssue", payload: { title: "blocked" } },
      ],
    });

    try {
      const result = await new Runtime().run({ goal: "mixed plan" });
      expect(result.success).toBe(false);
      expect(result.blockedBy).toBe("MUTATING_EXECUTION_DISABLED");
      expect(execute).not.toHaveBeenCalled();
    } finally {
      vi.mocked(planner.plan).mockRestore();
      void originalPlan;
      if (original) connectorRegistry.register(original);
    }
  });
});
