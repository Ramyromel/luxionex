/**
 * Machine-readable controls used by the runtime and governance tests.
 * A control is implemented only where an executable mechanism and tests exist.
 */
export const CONTROL_CATALOG = Object.freeze([
  { id: "LUX-CTRL-REQ-001", domain: "request", title: "Request schema validation", objective: "Reject malformed or untraceable requests", enforcement: "DecisionEngine.prepare", acceptance: "Missing actor, action, or resource never reaches an executor", status: "implemented" },
  { id: "LUX-CTRL-DEC-001", domain: "decision", title: "Single decision proposal", objective: "Create one immutable decision context per request", enforcement: "DecisionEngine.prepare", acceptance: "Every request receives decisionId and requestId", status: "implemented" },
  { id: "LUX-CTRL-POL-001", domain: "policy", title: "Default deny", objective: "Permit only explicitly allowlisted actions", enforcement: "PolicyEngine.evaluate", acceptance: "Unknown actions are denied and executor invocation count remains zero", status: "implemented" },
  { id: "LUX-CTRL-POL-002", domain: "policy", title: "Mutation restriction", objective: "Prevent unapproved state-changing operations", enforcement: "PolicyEngine.evaluate", acceptance: "Mutating actions are denied by the default policy", status: "implemented" },
  { id: "LUX-CTRL-EXE-001", domain: "execution", title: "Mandatory policy gate", objective: "Prevent execution before policy authorization", enforcement: "AgentRuntime.run", acceptance: "Executor is called only when policy decision allowed is true", status: "implemented" },
  { id: "LUX-CTRL-EVD-001", domain: "evidence", title: "Decision evidence", objective: "Record every allow or deny decision", enforcement: "EvidenceLedger.append", acceptance: "Each processed request produces a decision evidence record", status: "implemented" },
  { id: "LUX-CTRL-EVD-002", domain: "evidence", title: "Outcome evidence", objective: "Record execution result or failure", enforcement: "AgentRuntime.run", acceptance: "Allowed execution produces success or failure outcome evidence", status: "implemented" },
  { id: "LUX-CTRL-EVD-003", domain: "evidence", title: "Tamper-evident hash chain", objective: "Detect modifications and broken ordering", enforcement: "EvidenceLedger.verify", acceptance: "Any altered record or broken predecessor hash fails verification", status: "implemented" },
  { id: "LUX-CTRL-DAT-001", domain: "data", title: "Payload minimization", objective: "Avoid storing raw request payloads in evidence", enforcement: "DecisionEngine.prepare", acceptance: "Evidence contains a payload digest, not raw payload data", status: "implemented" },
  { id: "LUX-CTRL-OPS-001", domain: "operations", title: "Explicit runtime scope", objective: "Prevent documentation from implying production readiness", enforcement: "README and implementation status", acceptance: "Storage, identity, deployment, and external adapters are labelled not implemented", status: "implemented" }
]);

export const CONTROL_IDS = Object.freeze(CONTROL_CATALOG.map((control) => control.id));
