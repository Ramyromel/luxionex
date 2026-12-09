import { sha256 } from "./canonical-json.mjs";
import { decisionEngine } from "./decision-engine.mjs";
import { policyEngine } from "./policy-engine.mjs";
import { EvidenceLedger } from "./evidence-ledger.mjs";
import { TrustedIdentityRegistry, verifySignedApproval } from "./identity-approval.mjs";

export class AgentRuntime {
  constructor({
    decisions = decisionEngine,
    policies = policyEngine,
    ledger = new EvidenceLedger(),
    identityRegistry = new TrustedIdentityRegistry()
  } = {}) {
    this.decisions = decisions;
    this.policies = policies;
    this.ledger = ledger;
    this.identityRegistry = identityRegistry;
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
    let allowed = bindingValid
      && rawAuthorization.allowed === true
      && rawAuthorization.status === "allow";
    let reasons = bindingValid
      ? [...(rawAuthorization.reasons ?? [])]
      : ["AUTHORIZATION_BINDING_MISMATCH"];
    let identity = null;
    let approvalId = null;
    let nonceDigest = null;

    if (allowed) {
      const verified = verifySignedApproval({
        approval: request?.approval,
        proposal,
        policyVersion: rawAuthorization.policyVersion,
        identityRegistry: this.identityRegistry
      });
      if (!verified.ok) {
        allowed = false;
        reasons = [verified.reason];
      } else {
        identity = verified.identity;
        approvalId = verified.approvalId;
        nonceDigest = verified.nonceDigest;
        // Atomic compare-and-consume: the same signed approval can authorize
        // at most one runtime invocation, including across local processes.
        try {
          if (typeof this.ledger.consumeOnce !== "function") {
            allowed = false;
            reasons = ["APPROVAL_REPLAY_GUARD_UNAVAILABLE"];
          } else {
            const consumed = await this.ledger.consumeOnce(nonceDigest, {
              requestId: proposal.requestId,
              decisionId: proposal.decisionId,
              identityId: identity.identityId,
              identityKeyFingerprint: identity.keyFingerprint,
              approvalId,
              action: proposal.action,
              resource: proposal.resource,
              payloadDigest: proposal.payloadDigest,
              policyVersion: rawAuthorization.policyVersion
            });
            if (!consumed?.consumed) {
              allowed = false;
              reasons = ["APPROVAL_ALREADY_CONSUMED"];
            }
          }
        } catch {
          allowed = false;
          reasons = ["APPROVAL_REPLAY_GUARD_FAILURE"];
        }
      }
    } else if (reasons.length === 0) {
      reasons = rawAuthorization?.reasons?.length
        ? [...rawAuthorization.reasons]
        : ["POLICY_DENIED"];
    }

    const authorization = {
      decisionId: proposal.decisionId,
      requestId: proposal.requestId,
      policyVersion: rawAuthorization?.policyVersion ?? "unavailable",
      allowed,
      status: allowed ? "allow" : "deny",
      reasons,
      controlIds: [
        ...(rawAuthorization?.controlIds ?? []),
        "LUX-CTRL-IDN-001",
        "LUX-CTRL-APR-001",
        "LUX-CTRL-APR-002"
      ],
      evaluatedAt: new Date().toISOString()
    };
    const common = {
      requestId: proposal.requestId,
      decisionId: proposal.decisionId,
      actor: identity?.identityId ?? null,
      identityKeyFingerprint: identity?.keyFingerprint ?? null,
      approvalId,
      nonceDigest,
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
        outcome: allowed ? "allow" : "deny",
        reasons: authorization.reasons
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

    if (!allowed) {
      const recorded = await this.#appendOutcome({
        type: "outcome", ...common, outcome: "blocked", resultDigest: null
      });
      return {
        ok: false,
        status: recorded ? "blocked" : "evidence_failure",
        decisionId: proposal.decisionId,
        reasons: recorded ? authorization.reasons : ["EVIDENCE_OUTCOME_PERSISTENCE_FAILURE"],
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
      const executorReasons = ["EXECUTOR_NOT_CONFIGURED"];
      const recorded = await this.#appendOutcome({
        type: "outcome", ...common, outcome: "failed", resultDigest: null, reasons: executorReasons
      });
      return {
        ok: false,
        status: recorded ? "failed" : "evidence_failure",
        decisionId: proposal.decisionId,
        reasons: recorded ? executorReasons : ["EVIDENCE_OUTCOME_PERSISTENCE_FAILURE"],
        ...await this.#snapshot(proposal.requestId)
      };
    }

    let value;
    try {
      value = await executor(Object.freeze({
        action: proposal.action,
        resource: proposal.resource,
        payload: proposal.payload,
        actor: identity.identityId,
        identityKeyFingerprint: identity.keyFingerprint,
        approvalId,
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
