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

  async #snapshot(requestId) {
    try {
      const [evidence, evidenceIntegrity] = await Promise.all([
        this.ledger.list({ requestId }),
        this.ledger.verify()
      ]);
      return { evidence, evidenceIntegrity };
    } catch {
      return {
        evidence: [],
        evidenceIntegrity: { valid: false, failedAt: null, reason: "EVIDENCE_READ_FAILURE" }
      };
    }
  }

  async #appendOutcome(event) {
    try {
      await this.ledger.append(event);
      return true;
    } catch {
      return false;
    }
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

    // The decision record must be durably accepted before any executor can run.
    try {
      await this.ledger.append({
        type: "decision",
        ...common,
        outcome: explicitlyAllowed ? "allow" : "deny",
        reasons: authorization.reasons ?? []
      });
    } catch {
      return {
        ok: false,
        status: "blocked",
        decisionId: proposal.decisionId,
        reasons: ["EVIDENCE_DECISION_PERSISTENCE_FAILURE"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    if (!explicitlyAllowed) {
      const reasons = authorization.reasons?.length ? authorization.reasons : ["POLICY_DENIED"];
      const recorded = await this.#appendOutcome({
        type: "outcome", ...common, outcome: "blocked", resultDigest: null
      });
      return {
        ok: false,
        status: recorded ? "blocked" : "evidence_failure",
        decisionId: proposal.decisionId,
        reasons: recorded ? reasons : ["EVIDENCE_OUTCOME_PERSISTENCE_FAILURE"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    let preExecutionIntegrity;
    try {
      preExecutionIntegrity = await this.ledger.verify();
    } catch {
      preExecutionIntegrity = { valid: false, failedAt: null, reason: "EVIDENCE_READ_FAILURE" };
    }
    if (!preExecutionIntegrity.valid) {
      return {
        ok: false,
        status: "blocked",
        decisionId: proposal.decisionId,
        reasons: ["EVIDENCE_INTEGRITY_FAILURE"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    if (typeof executor !== "function") {
      const reasons = ["EXECUTOR_NOT_CONFIGURED"];
      const recorded = await this.#appendOutcome({
        type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons
      });
      return {
        ok: false,
        status: recorded ? "failed" : "evidence_failure",
        decisionId: proposal.decisionId,
        reasons: recorded ? reasons : ["EVIDENCE_OUTCOME_PERSISTENCE_FAILURE"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    let value;
    try {
      value = await executor(Object.freeze({
        action: proposal.action,
        resource: proposal.resource,
        payload: proposal.payload,
        actor: proposal.actor,
        requestId: proposal.requestId,
        decisionId: proposal.decisionId
      }));
    } catch (error) {
      const reason = error instanceof Error ? error.message : "EXECUTOR_FAILURE";
      const recorded = await this.#appendOutcome({
        type: "outcome", ...common, outcome: "failed",
        resultDigest: null, reasons: ["EXECUTOR_FAILURE"]
      });
      return {
        ok: false,
        status: recorded ? "failed" : "evidence_failure",
        decisionId: proposal.decisionId,
        reasons: recorded ? [reason] : ["EXECUTOR_FAILURE_UNRECORDED"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    let resultDigest = null;
    try {
      resultDigest = sha256(value === undefined ? null : value);
    } catch {
      // Execution succeeded; an unsupported output is explicitly marked without a digest.
    }
    const recorded = await this.#appendOutcome({
      type: "outcome", ...common, outcome: "executed", resultDigest
    });
    if (!recorded) {
      return {
        ok: false,
        status: "evidence_failure",
        execution: "completed_unrecorded",
        decisionId: proposal.decisionId,
        reasons: ["EXECUTION_COMPLETED_BUT_OUTCOME_EVIDENCE_NOT_PERSISTED"],
        value,
        ...await this.#snapshot(proposal.requestId)
      };
    }

    return {
      ok: true,
      status: "executed",
      decisionId: proposal.decisionId,
      value,
      ...await this.#snapshot(proposal.requestId)
    };
  }
}

export const agentRuntime = new AgentRuntime();
