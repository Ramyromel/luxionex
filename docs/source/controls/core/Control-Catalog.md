# LUXIONEX Control Catalog

- ID: LUX-CAT-CTRL-001
- Version: 0.2
- Status: Draft — measurable control baseline
- Authority: Enterprise Constitution → Governance Framework → Standards and Policies

## 1. Control status rules

- **Implemented:** executable enforcement point exists and mapped acceptance tests pass in CI.
- **Partial:** mechanism exists but one or more acceptance criteria are unmet.
- **Planned:** documented design only.
- **Blocked:** documented dependency prevents implementation.
- **Retired:** no longer applicable; retained for traceability.

A control MUST NOT be labelled implemented based only on prose or an unrelated test.

## 2. Control catalog

| Control ID | Domain | Objective / mandatory behavior | Enforcement point | Acceptance criterion | Verification | Status |
|---|---|---|---|---|---|---|
| LUX-CTRL-REQ-001 | Request | Validate actor, action, resource, request ID, and JSON payload | DecisionEngine | Missing required fields are denied; executor calls = 0 | Invalid-request test | Implemented |
| LUX-CTRL-DEC-001 | Decision | Create a unique decision and request context | DecisionEngine | Every proposal has IDs, timestamp, and payload digest | Authorized/denied runtime tests | Implemented |
| LUX-CTRL-POL-001 | Policy | Deny actions not explicitly allowlisted | PolicyEngine | Unknown action denied; executor calls = 0 | Unknown-action test | Implemented |
| LUX-CTRL-POL-002 | Policy | Deny state-changing actions by default | PolicyEngine | Mutation denied even with caller-supplied approval flag | Mutation test | Implemented |
| LUX-CTRL-EXE-001 | Execution | Require a matching explicit allow decision before execution | AgentRuntime | Missing/mismatched/deny authorization never invokes executor | Denial and binding tests | Implemented |
| LUX-CTRL-EVD-001 | Evidence | Record every authorization decision | EvidenceLedger | Decision record exists for allow and deny | Runtime evidence tests | Implemented |
| LUX-CTRL-EVD-002 | Evidence | Record blocked, executed, and failed outcomes | AgentRuntime | Outcome event follows each processed decision | Success/failure tests | Implemented |
| LUX-CTRL-EVD-003 | Evidence | Detect record alteration and broken hash links | EvidenceLedger | Tampered record fails verification | Tampering test | Implemented |
| LUX-CTRL-DAT-001 | Data | Minimize evidence content | DecisionEngine / AgentRuntime | Raw payload and executor output are absent from ledger | Payload-minimization test | Implemented |
| LUX-CTRL-OPS-001 | Operations | Separate implemented behavior from planned capabilities | README / implementation status | Production gaps are explicitly disclosed | Documentation status test | Implemented |

## 3. Machine-readable source

The executable registry is `src/governance/control-catalog.mjs`. The catalog and registry MUST be changed together. Each implemented control MUST remain mapped to at least one acceptance test in `tests/governance/`.

## 4. Scope limitations

The current runtime uses an in-memory evidence ledger, caller-supplied actor labels, and injected executors. Durable audit storage, authenticated identity, production adapters, mutation approvals, and deployment controls remain planned. See [Implementation Status](../../../IMPLEMENTATION-STATUS.md).
