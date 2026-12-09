import { sha256 } from "./canonical-json.mjs";
import { decisionEngine } from "./decision-engine.mjs";
import { policyEngine } from "./policy-engine.mjs";
import { EvidenceLedger } from "./evidence-ledger.mjs";

export class AgentRuntime {
  constructor({ decisions = decisionEngine, policies = policyEngine, ledger = new EvidenceLedger() } = {}) {
    this.decisions = decisions;
    this.policies = policies;
    this.ledger = ledger;
  }

  async run(request, executor) {
    const proposal = this.decisions.prepare(request);
    const authorization = this.policies.evaluate(proposal);
    const common = {
      requestId: proposal.requestId,
      decisionId: proposal.decisionId,
      action: proposal.action,
      resource: proposal.resource,
      payloadDigest: proposal.payloadDigest,
      policyVersion: authorization.policyVersion,
      controlIds: authorization.controlIds
    };

    this.ledger.append({
      type: "decision",
      ...common,
      outcome: authorization.status,
      reasons: authorization.reasons
    });

    if (!authorization.allowed) {
      const result = { ok: false, status: "blocked", decisionId: proposal.decisionId, reasons: authorization.reasons };
      this.ledger.append({ type: "outcome", ...common, outcome: "blocked", resultDigest: null });
      return { ...result, evidence: this.ledger.list({ requestId: proposal.requestId }) };
    }

    if (typeof executor !== "function") {
      const result = { ok: false, status: "failed", decisionId: proposal.decisionId, reasons: ["EXECUTOR_NOT_CONFIGURED"] };
      this.ledger.append({ type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons: result.reasons });
      return { ...result, evidence: this.ledger.list({ requestId: proposal.requestId }) };
    }

    try {
      const value = await executor(Object.freeze({
        action: proposal.action,
        resource: proposal.resource,
        payload: proposal.payload,
        actor: proposal.actor,
        requestId: proposal.requestId,
        decisionId: proposal.decisionId
      }));
      const resultDigest = sha256(value); // Store only a digest; raw executor output is deliberately not persisted.
      this.ledger.append({ type: "outcome", ...common, outcome: "executed", resultDigest });
      return { ok: true, status: "executed", decisionId: proposal.decisionId, value, evidence: this.ledger.list({ requestId: proposal.requestId }) };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "EXECUTOR_FAILURE";
      this.ledger.append({ type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons: ["EXECUTOR_FAILURE"] });
      return { ok: false, status: "failed", decisionId: proposal.decisionId, reasons: [reason], evidence: this.ledger.list({ requestId: proposal.requestId }) };
    }
  }
}

export const agentRuntime = new AgentRuntime();
