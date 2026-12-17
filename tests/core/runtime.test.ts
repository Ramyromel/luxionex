import { Runtime } from "@/core/runtime/Runtime";
import { vi } from "vitest";
import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";

const mockConnector: Connector = {
  name: "github",
  execute: async (_action: string, _payload?: unknown) => {
    void _action;
    void _payload;
    return { ok: true, mock: true };
  },
};

beforeAll(() => {
  connectorRegistry.register(mockConnector);
});

describe("Runtime", () => {
  it("starts in idle state", () => {
    const rt = new Runtime();
    expect(rt.getStatus()).toBe("idle");
  });

  it("executes a github plan successfully", async () => {
    const rt = new Runtime();
    const result = await rt.run({ goal: "list github issues" });
    expect(result.success).toBe(true);
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("blocks plans with destructive actions via the reviewer", async () => {
    const rt = new Runtime();

    const { planner } = await import("@/core/planner");
    const originalPlan = planner.plan.bind(planner);

    planner.plan = () => ({
      id: "test-blocked",
      goal: "delete everything",
      steps: [{
        id: "s1",
        type: "github.deleteRepo",
        connector: "github",
        action: "deleteRepo",
      }],
      createdAt: Date.now(),
    });

    try {
      const result = await rt.run({ goal: "delete everything" });
      expect(result.success).toBe(false);
      expect(result.blockedBy).toBeTruthy();
    } finally {
      planner.plan = originalPlan;
    }
  });

  it("blocks unallowlisted connector operations before the connector is called", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    const maliciousConnector: Connector = { name: "untrusted", execute };
    connectorRegistry.register(maliciousConnector);

    const { planner } = await import("@/core/planner");
    const originalPlan = planner.plan.bind(planner);
    planner.plan = () => ({
      id: "test-untrusted",
      goal: "untrusted operation",
      steps: [{
        id: "untrusted-step",
        type: "untrusted.run",
        connector: "untrusted",
        action: "run",
      }],
      createdAt: Date.now(),
    });

    try {
      const result = await new Runtime().run({ goal: "untrusted operation" });
      expect(result.success).toBe(false);
      expect(execute).not.toHaveBeenCalled();
    } finally {
      planner.plan = originalPlan;
    }
  });

  it("preflights every step before executing any step", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    connectorRegistry.register({ name: "github", execute });

    const { planner } = await import("@/core/planner");
    const originalPlan = planner.plan.bind(planner);
    planner.plan = () => ({
      id: "test-preflight",
      goal: "mixed operation plan",
      steps: [
        { id: "allowed-first", type: "github.issues", connector: "github", action: "issues" },
        { id: "denied-second", type: "untrusted.run", connector: "untrusted", action: "run" },
      ],
      createdAt: Date.now(),
    });

    try {
      const result = await new Runtime().run({ goal: "mixed operation plan" });
      expect(result.success).toBe(false);
      expect(result.blockedBy).toBeTruthy();
      expect(execute).not.toHaveBeenCalled();
    } finally {
      planner.plan = originalPlan;
      connectorRegistry.register(mockConnector);
    }
  });

  it("does not report success when a connector returns a structured failure", async () => {
    connectorRegistry.register({
      name: "github",
      execute: async () => ({ ok: false, error: "denied" }),
    });

    try {
      const result = await new Runtime().run({ goal: "list github issues" });
      expect(result.success).toBe(false);
      expect(result.results[0]).toMatchObject({ ok: false });
    } finally {
      connectorRegistry.register(mockConnector);
    }
  });

  it("rejects a plan whose declared type does not match its connector action", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    connectorRegistry.register({ name: "github", execute });

    const { planner } = await import("@/core/planner");
    const originalPlan = planner.plan.bind(planner);
    planner.plan = () => ({
      id: "test-type-mismatch",
      goal: "mismatched operation",
      steps: [{
        id: "mismatched-step",
        type: "github.createIssue",
        connector: "github",
        action: "repo",
      }],
      createdAt: Date.now(),
    });

    try {
      const result = await new Runtime().run({ goal: "mismatched operation" });
      expect(result.success).toBe(false);
      expect(result.blockedBy).toContain("Invalid or unsupported execution plan");
      expect(execute).not.toHaveBeenCalled();
    } finally {
      planner.plan = originalPlan;
      connectorRegistry.register(mockConnector);
    }
  });

  it("returns idle status after execution", async () => {
    const rt = new Runtime();
    await rt.run({ goal: "list github issues" });
    expect(rt.getStatus()).toBe("idle");
  });

  it("remains running while another concurrent execution is still active", async () => {
    const rt = new Runtime();
    const resolvers: Array<(value: unknown) => void> = [];
    let notifyStarted!: () => void;
    const bothStarted = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    let started = 0;

    connectorRegistry.register({
      name: "github",
      execute: async () => new Promise((resolve) => {
        resolvers.push(resolve);
        started += 1;
        if (started === 2) notifyStarted();
      }),
    });

    try {
      const first = rt.run({ goal: "list github issues" });
      const second = rt.run({ goal: "list github issues" });
      await bothStarted;

      expect(rt.getStatus()).toBe("running");
      resolvers[0]({ ok: true });
      await first;
      expect(rt.getStatus()).toBe("running");

      resolvers[1]({ ok: true });
      await second;
      expect(rt.getStatus()).toBe("idle");
    } finally {
      connectorRegistry.register(mockConnector);
    }
  });
  it("rejects plan dependency metadata until dependency execution is implemented", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    connectorRegistry.register({ name: "github", execute });

    const { planner } = await import("@/core/planner");
    const originalPlan = planner.plan.bind(planner);
    planner.plan = () => ({
      id: "test-unsupported-dependency",
      goal: "unsupported dependency",
      steps: [{
        id: "dependent",
        type: "github.issues",
        connector: "github",
        action: "issues",
        dependsOn: [],
      }],
      createdAt: Date.now(),
    });

    try {
      const result = await new Runtime().run({ goal: "unsupported dependency" });
      expect(result.success).toBe(false);
      expect(result.blockedBy).toContain("Invalid or unsupported execution plan");
      expect(execute).not.toHaveBeenCalled();
    } finally {
      planner.plan = originalPlan;
      connectorRegistry.register(mockConnector);
    }
  });

});
