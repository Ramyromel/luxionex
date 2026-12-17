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

  async execute(
    connectorName: string,
    action: string,
    payload?: unknown,
    expectedConnector?: Connector
  ): Promise<unknown> {
    const connector = this.get(connectorName);
    if (!connector) {
      log.warn("Connector not found", { connector: connectorName, action });
      return { ok: false, error: "Connector not found.", reason: "CONNECTOR_NOT_FOUND" };
    }
    if (expectedConnector && connector !== expectedConnector) {
      return { ok: false, error: "Connector changed after preflight.", reason: "CONNECTOR_INSTANCE_CHANGED" };
    }

    const definition = getActionDefinition(connectorName, action);
    if (!definition) {
      return { ok: false, error: "Action is not registered.", reason: "ACTION_NOT_REGISTERED" };
    }

    const decision = policyEngine.evaluate({ connector: connectorName, action, payload });
    if (!decision.allow) {
      log.warn("Connector operation denied", { connector: connectorName, action, reason: decision.reason });
      return { ok: false, error: "Operation denied by policy.", reason: decision.reason };
    }

    if (decision.action.id !== definition.id ||
        decision.action.connector !== connectorName ||
        decision.action.action !== action) {
      log.error("Policy decision/action binding mismatch", { connector: connectorName, action });
      return { ok: false, error: "Policy decision is not bound to the requested action.", reason: "POLICY_DECISION_BINDING_MISMATCH" };
    }

    // Recheck the connector instance after policy evaluation to prevent replacement races.
    if (this.get(connectorName) !== connector ||
        (expectedConnector && connector !== expectedConnector)) {
      return { ok: false, error: "Connector changed during authorization.", reason: "CONNECTOR_INSTANCE_CHANGED" };
    }

    log.debug("Executing policy-approved connector operation", { connector: connectorName, action, actionId: definition.id });
    return connector.execute(action, payload);
  }
}

export const connectorManager = new ConnectorManager();
