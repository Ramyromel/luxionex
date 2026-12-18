import { afterEach, describe, expect, it, vi } from "vitest";
import type { Connector } from "@/core/interfaces/connector";
import { ConnectorManager } from "@/core/manager/ConnectorManager";
import { decisionEngine } from "@/core/decision/DecisionEngine";

describe("policy decision binding", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns the canonical registry action ID with an allowed decision", async () => {
    await expect(decisionEngine.evaluate({
      connector: "github",
      action: "repo",
    })).resolves.toEqual({
      allow: true,
      actionId: "github.repo",
    });
  });

  it("denies connector dispatch when the decision is not bound to the requested action", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager();
    manager.register(connector);

    vi.spyOn(decisionEngine, "evaluate").mockResolvedValue({
      allow: true,
      actionId: "github.issues",
    });

    const result = await manager.execute("github", "repo");

    expect(result).toMatchObject({
      ok: false,
      reason: "POLICY_DECISION_BINDING_MISMATCH",
    });
    expect(execute).not.toHaveBeenCalled();
  });

  it("dispatches only when the policy decision matches the registered action", async () => {
    const execute = vi.fn(async () => ({ ok: true, repository: "verified" }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager();
    manager.register(connector);

    const result = await manager.execute("github", "repo");

    expect(result).toEqual({ ok: true, repository: "verified" });
    expect(execute).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith("repo", undefined);
  });
});
