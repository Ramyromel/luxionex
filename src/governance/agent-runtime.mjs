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
    let rawAuthorization;
    try {
      rawAuthorization = this.policies.evaluate(proposal);
    } catch {
      rawAuthorization = null;
    }

    const bindingValid = rawAuthorization?.decisionId === proposal.decisionId
      && rawAuthorization?.requestId === proposal.requestId;
    const authorization = bindingValid
      ? rawAuthorization
      : {
          decisionId: proposal.decisionId,
          requestId: proposal.requestId,
          policyVersion: rawAuthorization?.policyVersion ?? "unavailable",
          allowed: false,
          status: "deny",
          reasons: ["AUTHORIZATION_BINDING_MISMATCH"],
          controlIds: ["LUX-CTRL-EXE-001"],
          evaluatedAt: new Date().toISOString()
        };
    const explicitlyAllowed = authorization.allowed === true && authorization.status === "allow";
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
      outcome: explicitlyAllowed ? "allow" : "deny",
      reasons: authorization.reasons ?? []
    });

    if (!explicitlyAllowed) {
      const reasons = authorization.reasons?.length ? authorization.reasons : ["POLICY_DENIED"];
      const result = { ok: false, status: "blocked", decisionId: proposal.decisionId, reasons };
      this.ledger.append({ type: "outcome", ...common, outcome: "blocked", resultDigest: null });
      return { ...result, evidence: this.ledger.list({ requestId: proposal.requestId }), evidenceIntegrity: this.ledger.verify() };
    }

    const preExecutionIntegrity = this.ledger.verify();
    if (!preExecutionIntegrity.valid) {
      return {
        ok: false,
        status: "blocked",
        decisionId: proposal.decisionId,
        reasons: ["EVIDENCE_INTEGRITY_FAILURE"],
        evidence: this.ledger.list({ requestId: proposal.requestId }),
        evidenceIntegrity: preExecutionIntegrity
      };
    }

    if (typeof executor !== "function") {
      const result = { ok: false, status: "failed", decisionId: proposal.decisionId, reasons: ["EXECUTOR_NOT_CONFIGURED"] };
      this.ledger.append({ type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons: result.reasons });
      return { ...result, evidence: this.ledger.list({ requestId: proposal.requestId }), evidenceIntegrity: this.ledger.verify() };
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
      let resultDigest = null;
      try {
        resultDigest = sha256(value === undefined ? null : value);
      } catch {
        // Execution succeeded, but non-JSON output cannot be safely fingerprinted.
      }
      this.ledger.append({ type: "outcome", ...common, outcome: "executed", resultDigest });
      return { ok: true, status: "executed", decisionId: proposal.decisionId, value, evidence: this.ledger.list({ requestId: proposal.requestId }), evidenceIntegrity: this.ledger.verify() };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "EXECUTOR_FAILURE";
      this.ledger.append({ type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons: ["EXECUTOR_FAILURE"] });
      return { ok: false, status: "failed", decisionId: proposal.decisionId, reasons: [reason], evidence: this.ledger.list({ requestId: proposal.requestId }), evidenceIntegrity: this.ledger.verify() };
    }
  }
}

export const agentRuntime = new AgentRuntime();
