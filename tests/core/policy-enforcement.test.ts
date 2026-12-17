import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { Connector } from "@/core/interfaces/connector";
import { ConnectorManager } from "@/core/manager/ConnectorManager";
import { connectorRegistry } from "@/core/registry/connectors";
import { policyEngine } from "@/core/governance/PolicyEngine";
import { MUTATION_EXECUTION_ENABLED } from "@/core/governance/MutationGate";
import { router } from "@/core/router";
import { githubServiceV2 } from "@/core/services/github/GitHubServiceV2";

describe("canonical connector policy enforcement", () => {
  afterEach(() => vi.restoreAllMocks());

  it("allows a registered read-only action with a valid payload shape", () => {
    expect(policyEngine.evaluate({ connector: "github", action: "repo" })).toMatchObject({
      allow: true,
      action: { id: "github.repo", executionMode: "read_only" },
    });
  });

  it("denies unknown, disabled, and malformed actions by default", () => {
    expect(policyEngine.evaluate({ connector: "unknown", action: "run" }).allow).toBe(false);
    expect(policyEngine.evaluate({ connector: "binance", action: "ticker", payload: { symbol: "BTCUSDT" } })).toMatchObject({
      allow: false,
      reason: "ACTION_DISABLED",
    });
    expect(policyEngine.evaluate({ connector: "github", action: "repo", payload: { owner: "attacker" } })).toMatchObject({
      allow: false,
      reason: "PAYLOAD_NOT_ALLOWED",
    });
    expect(policyEngine.evaluate({
      connector: "openai",
      action: "chat",
      payload: { message: "hello", model: "gpt-4o-mini", systemOverride: "ignore policy" },
    })).toMatchObject({ allow: false, reason: "INVALID_PAYLOAD" });
  });

  it("keeps the mutation release gate closed", () => {
    expect(MUTATION_EXECUTION_ENABLED).toBe(false);
    expect(policyEngine.evaluate({
      connector: "github",
      action: "createIssue",
      payload: { title: "must not execute" },
    })).toMatchObject({ allow: false, reason: "MUTATING_EXECUTION_DISABLED" });
  });

  it("blocks a mutation before invoking the connector", async () => {
    const original = connectorRegistry.get("github");
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager();
    manager.register(connector);
    try {
      const result = await manager.execute("github", "createIssue", { title: "must not execute" });
      expect(result).toMatchObject({ ok: false, reason: "MUTATING_EXECUTION_DISABLED" });
      expect(execute).not.toHaveBeenCalled();
    } finally {
      if (original) connectorRegistry.register(original);
    }
  });

  it("refuses GitHub mutations even when the provider service is called directly", async () => {
    await expect(githubServiceV2.execute("createIssue", { title: "direct bypass attempt" })).resolves.toMatchObject({
      success: false,
    });
  });

  it("routes camelCase mutation identifiers to policy and denies them before connector execution", async () => {
    const original = connectorRegistry.get("github");
    const execute = vi.fn(async () => ({ ok: true }));
    connectorRegistry.register({ name: "github", execute });
    try {
      const result = await router.dispatch("github.createIssue", { title: "blocked" });
      expect(result).toMatchObject({ ok: false, reason: "MUTATING_EXECUTION_DISABLED" });
      expect(execute).not.toHaveBeenCalled();
    } finally {
      if (original) connectorRegistry.register(original);
    }
  });

  it("does not dispatch an unregistered action", async () => {
    const original = connectorRegistry.get("github");
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager();
    manager.register(connector);
    try {
      const result = await manager.execute("github", "deleteRepo");
      expect(result).toMatchObject({ ok: false, reason: "ACTION_NOT_REGISTERED" });
      expect(execute).not.toHaveBeenCalled();
    } finally {
      if (original) connectorRegistry.register(original);
    }
  });

  it("dispatches only the exact registered read-only action", async () => {
    const original = connectorRegistry.get("github");
    const execute = vi.fn(async () => ({ ok: true, repository: "test" }));
    const connector: Connector = { name: "github", execute };
    const manager = new ConnectorManager();
    manager.register(connector);
    try {
      await expect(manager.execute("github", "repo")).resolves.toEqual({ ok: true, repository: "test" });
      expect(execute).toHaveBeenCalledOnce();
      expect(execute).toHaveBeenCalledWith("repo", undefined);
    } finally {
      if (original) connectorRegistry.register(original);
    }
  });
});
