import "server-only";
import { connectorRegistry } from "@/core/registry/connectors";
import type { Connector } from "@/core/interfaces/connector";
import { decisionEngine } from "@/core/decision/DecisionEngine";
import { logger } from "@/core/logger";
import { getActionDefinition } from "@/core/governance/ActionRegistry";
import type { ExecutionAuthorization, GovernanceRequest } from "@/core/governance/GovernanceTypes";
import type { GovernanceCoordinator, PreparedExecution } from "@/core/governance/GovernanceCoordinator";
import { canonicalJson } from "@/core/governance/Canonical";
import { MUTATION_EXECUTION_ENABLED } from "@/core/governance/MutationGate";

const log = logger.child("ConnectorManager");

export class ConnectorManager {
  constructor(private readonly governanceCoordinator?: GovernanceCoordinator) {}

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

  async executeGoverned(
    connectorName: string,
    actionName: string,
    payload: unknown,
    request: GovernanceRequest,
    authorization: ExecutionAuthorization,
    expectedConnector?: Connector
  ): Promise<unknown> {
    const definition = getActionDefinition(connectorName, actionName);
    if (!definition || definition.executionMode !== "mutating" || !definition.enabled) {
      return { ok: false, error: "Mutating action is not enabled in the registry." };
    }
    const coordinator = this.governanceCoordinator;
    if (!coordinator) {
      return { ok: false, error: "Governance coordinator is not configured.", reason: "GOVERNANCE_NOT_CONFIGURED" };
    }
    if (request.actionId !== definition.id || canonicalJson(request.payload) !== canonicalJson(payload)) {
      return { ok: false, error: "Governance request does not match connector payload.", reason: "GOVERNANCE_REQUEST_MISMATCH" };
    }

    const connector = this.get(connectorName);
    if (!connector) return { ok: false, error: "Connector not found." };
    if (expectedConnector && connector !== expectedConnector) {
      return { ok: false, error: "Connector changed after preflight.", reason: "CONNECTOR_INSTANCE_CHANGED" };
    }

    let prepared: PreparedExecution;
    try {
      prepared = await coordinator.prepare(definition, request, authorization);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "GOVERNANCE_DENIED";
      log.warn("Governed connector operation denied", { connector: connectorName, action: actionName, reason });
      return { ok: false, error: "Governance authorization denied.", reason };
    }

    // Defense in depth: even an incorrectly injected coordinator cannot bypass
    // the release-level mutation kill switch.
    if (!MUTATION_EXECUTION_ENABLED) {
      return { ok: false, error: "Mutating execution is disabled.", reason: "MUTATING_EXECUTION_DISABLED" };
    }

    if (this.get(connectorName) !== connector) {
      try {
        await coordinator.recordOutcome(prepared, "failed", undefined, "CONNECTOR_INSTANCE_CHANGED");
      } catch {
        log.error("Could not record connector replacement after authorization", { connector: connectorName, action: actionName });
      }
      return { ok: false, error: "Connector changed after authorization.", reason: "CONNECTOR_INSTANCE_CHANGED" };
    }

    let result: unknown;
    try {
      result = await connector.execute(actionName, payload);
    } catch (error) {
      const errorCode = error instanceof Error ? error.name : "UnknownError";
      try {
        await coordinator.recordOutcome(prepared, "indeterminate", undefined, errorCode);
      } catch {
        log.error("Execution outcome evidence unavailable after connector error", { connector: connectorName, action: actionName });
      }
      return { ok: false, error: "Connector execution outcome is indeterminate.", status: "indeterminate" };
    }

    const failed = result === null || result === undefined ||
      (typeof result !== "object") ||
      (!Array.isArray(result) &&
        ((result as Record<string, unknown>).ok === false ||
         (result as Record<string, unknown>).success === false));

    try {
      await coordinator.recordOutcome(
        prepared,
        failed ? "failed" : "succeeded",
        result,
        failed ? "CONNECTOR_REPORTED_FAILURE" : undefined
      );
    } catch {
      // The connector may already have changed remote state. Never retry it here.
      log.error("Execution outcome evidence unavailable after connector completion", { connector: connectorName, action: actionName });
      return { ok: false, error: "Execution outcome evidence could not be persisted.", status: "indeterminate" };
    }

    return failed ? { ok: false, result } : { ok: true, result };
  }

  async execute(
    connectorName: string,
    action: string,
    payload?: unknown,
    expectedConnector?: Connector
  ): Promise<unknown> {
    const connector = this.get(connectorName);
    if (!connector) {
      log.error("Connector not found", { connector: connectorName });
      return { ok: false, error: "Connector not found." };
    }

    // A preflighted runtime plan must execute the exact connector instance it reviewed.
    if (expectedConnector && connector !== expectedConnector) {
      log.warn("Connector changed after preflight", { connector: connectorName, action });
      return { ok: false, error: "Connector changed after preflight." };
    }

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

    // Require a positive decision bound to the exact action registered for
    // this connector. A boolean allow without the matching action ID is not
    // sufficient authorization to dispatch.
    const registeredAction = getActionDefinition(connectorName, action);
    if (!registeredAction || policy.actionId !== registeredAction.id) {
      log.error("Policy decision/action binding mismatch", { connector: connectorName, action });
      return {
        ok: false,
        error: "Policy decision is not bound to the requested action.",
        reason: "POLICY_DECISION_BINDING_MISMATCH",
      };
    }

    // Recheck after the asynchronous policy evaluation to close the registry
    // replacement race between preflight and invocation.
    if (this.get(connectorName) !== connector) {
      log.warn("Connector changed during policy evaluation", { connector: connectorName, action });
      return { ok: false, error: "Connector changed after preflight." };
    }

    // Never log connector payloads: they may contain prompts or sensitive data.
    log.debug("Executing connector operation", { connector: connectorName, action });
    return connector.execute(action, payload);
  }
}

export const connectorManager = new ConnectorManager();
