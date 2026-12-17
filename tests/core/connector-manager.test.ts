import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectorManager } from "@/core/manager/ConnectorManager";
import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";

describe("ConnectorManager execution boundary", () => {
  afterEach(() => {
    // The registry is process-local; replace the test connector with a denying stub.
    connectorRegistry.register({
      name: "github",
      execute: async () => ({ ok: false, error: "test connector reset" }),
    });
  });

  it("denies a GitHub mutation before invoking the connector", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    const connector: Connector = { name: "github", execute };
    connectorRegistry.register(connector);

    const result = await new ConnectorManager().execute("github", "createIssue", {
      title: "should never execute",
    });

    expect(result).toMatchObject({ ok: false });
    expect(execute).not.toHaveBeenCalled();
  });

  it("allows a valid allowlisted read operation", async () => {
    const execute = vi.fn(async () => ({ ok: true, repository: "Ramyromel/luxionex" }));
    connectorRegistry.register({ name: "github", execute });

    const result = await new ConnectorManager().execute("github", "repo");

    expect(result).toMatchObject({ ok: true, repository: "Ramyromel/luxionex" });
    expect(execute).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith("repo", undefined);
  });

  it("refuses to execute a connector instance different from the preflighted one", async () => {
    const preflightedExecute = vi.fn(async () => ({ ok: true }));
    const replacementExecute = vi.fn(async () => ({ ok: true }));
    const preflighted: Connector = { name: "github", execute: preflightedExecute };
    connectorRegistry.register(preflighted);
    connectorRegistry.register({ name: "github", execute: replacementExecute });

    const result = await new ConnectorManager().execute("github", "repo", undefined, preflighted);

    expect(result).toMatchObject({ ok: false });
    expect(preflightedExecute).not.toHaveBeenCalled();
    expect(replacementExecute).not.toHaveBeenCalled();
  });

  it("denies unknown connector actions without invoking a registered connector", async () => {
    const execute = vi.fn(async () => ({ ok: true }));
    connectorRegistry.register({ name: "github", execute });

    const result = await new ConnectorManager().execute("github", "unlisted-action");

    expect(result).toMatchObject({ ok: false });
    expect(execute).not.toHaveBeenCalled();
  });
});
