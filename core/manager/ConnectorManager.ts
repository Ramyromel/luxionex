import "server-only";
import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";
import { decisionEngine } from "@/core/decision/DecisionEngine";
import { logger } from "@/core/logger";

const log = logger.child("ConnectorManager");

export class ConnectorManager {
  register(connector: Connector) {
    connectorRegistry.register(connector);
    log.info("Connector registered", { connector: connector.name });
  }

  get(name: string): Connector | undefined {
    return connectorRegistry.get(name);
  }

  list(): string[] {
    return connectorRegistry.list();
  }

  async execute(connectorName: string, action: string, payload?: unknown): Promise<unknown> {
    const policy = await decisionEngine.evaluate({
      connector: connectorName,
      action,
      payload,
    });

    if (!policy.allow) {
      log.warn("Connector operation denied", {
        connector: connectorName,
        action,
        reason: policy.reason ?? "POLICY_DENIED",
      });
      return {
        ok: false,
        error: "Operation denied by execution policy.",
        reason: policy.reason ?? "POLICY_DENIED",
      };
    }

    const connector = this.get(connectorName);
    if (!connector) {
      log.error("Connector not found", { connector: connectorName });
      return { ok: false, error: "Connector not found." };
    }

    // Never log connector payloads: they may contain prompts or sensitive data.
    log.debug("Executing connector operation", { connector: connectorName, action });
    return connector.execute(action, payload);
  }
}

export const connectorManager = new ConnectorManager();
