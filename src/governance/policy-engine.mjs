import { CONTROL_IDS } from "./control-catalog.mjs";

/**
 * The default policy intentionally permits only read-only operations.
 * Deployments must provide a separately reviewed policy before adding actions.
 */
export class PolicyEngine {
  #allowedActions;

  constructor({ allowedActions = ["github.repository.read", "github.issues.list"] } = {}) {
    this.#allowedActions = new Set(allowedActions);
    this.version = "1.0.0";
  }

  evaluate(proposal) {
    const reasons = [];
    const controls = ["LUX-CTRL-POL-001", "LUX-CTRL-POL-002"];
    if (!proposal?.valid) {
      reasons.push(...(proposal?.validationErrors ?? ["INVALID_DECISION_PROPOSAL"]));
      return this.#result(proposal, false, reasons, controls);
    }
    if (!this.#allowedActions.has(proposal.action)) {
      reasons.push("ACTION_NOT_EXPLICITLY_ALLOWED");
    }
    // No write, delete, transfer, trade, or other state-changing action is
    // permitted by the default policy, regardless of caller-supplied flags.
    if (/(^|\.)(create|update|delete|remove|write|transfer|trade|execute|publish|deploy)(\.|$)/i.test(proposal.action)) {
      reasons.push("MUTATING_ACTION_DENIED_BY_DEFAULT");
    }
    return this.#result(proposal, reasons.length === 0, reasons, controls);
  }

  #result(proposal, allowed, reasons, controlIds) {
    return Object.freeze({
      decisionId: proposal?.decisionId ?? "invalid",
      requestId: proposal?.requestId ?? "invalid",
      policyVersion: this.version,
      allowed,
      status: allowed ? "allow" : "deny",
      reasons: Object.freeze(reasons),
      controlIds: Object.freeze([...new Set([...controlIds, ...(proposal?.controlIds ?? [])])]),
      evaluatedAt: new Date().toISOString()
    });
  }
}

export const policyEngine = new PolicyEngine();
