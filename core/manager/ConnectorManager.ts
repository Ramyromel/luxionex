import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";
import { logger } from "@/core/logger";
import { getActionDefinition } from "@/core/governance/ActionRegistry";
import { policyEngine } from "@/core/governance/PolicyEngine";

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
    const connector = this.get(connectorName);
    if (!connector) {
      log.warn("Connector not found", { connector: connectorName, action });
      return { ok: false, error: "Connector not found.", reason: "CONNECTOR_NOT_FOUND" };
    }

    // Every dispatch passes the same canonical registry and policy decision.
    const definition = getActionDefinition(connectorName, action);
    if (!definition) {
      return { ok: false, error: "Action is not registered.", reason: "ACTION_NOT_REGISTERED" };
    }

    const decision = policyEngine.evaluate({ connector: connectorName, action, payload });
    if (!decision.allow) {
      log.warn("Connector operation denied", { connector: connectorName, action, reason: decision.reason });
      return { ok: false, error: "Operation denied by policy.", reason: decision.reason };
    }

    // Bind authorization to the exact registered action; never accept a bare allow boolean.
    if (decision.action.id !== definition.id ||
        decision.action.connector !== connectorName ||
        decision.action.action !== action) {
      log.error("Policy decision/action binding mismatch", { connector: connectorName, action });
      return { ok: false, error: "Policy decision is not bound to the requested action.", reason: "POLICY_DECISION_BINDING_MISMATCH" };
    }

    // Do not log payloads; they may contain prompts, user data, or credentials.
    log.debug("Executing policy-approved connector operation", { connector: connectorName, action, actionId: definition.id });
    return connector.execute(action, payload);
  }
}

export const connectorManager = new ConnectorManager();
