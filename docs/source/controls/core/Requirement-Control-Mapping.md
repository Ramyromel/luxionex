# LUXIONEX Requirement-Control Mapping

- ID: LUX-MAP-REQ-001
- Version: 0.3
- Status: Draft — executable baseline mapping
- Authority: Enterprise Constitution → Governance Framework → Standards

## 1. Mapping rules

Each requirement MUST map to one or more uniquely identified controls. Each implemented control MUST map to an acceptance test and evidence output. A requirement without an implemented control remains a gap; mapping alone does not establish compliance.

## 2. Requirement-to-control matrix

| Requirement ID | Requirement / acceptance expectation | Control ID | Verification evidence |
|---|---|---|---|
| LUX-REQ-001 | Reject requests missing action or resource; actor label is not trusted | LUX-CTRL-REQ-001 | Invalid-request test; decision denial record |
| LUX-REQ-002 | Assign decision and request identifiers and payload digest | LUX-CTRL-DEC-001 | Runtime proposal and signed approval binding |
| LUX-REQ-003 | Deny actions absent from the explicit allowlist | LUX-CTRL-POL-001 | Unknown-action test; executor call count = 0 |
| LUX-REQ-004 | Deny state-changing actions by default | LUX-CTRL-POL-002 | Mutation test; executor call count = 0 |
| LUX-REQ-005 | Execute only after matching policy authorization and valid evidence integrity | LUX-CTRL-EXE-001 | Authorization, identity, and evidence-gate tests |
| LUX-REQ-006 | Record each allow/deny decision and outcome | LUX-CTRL-EVD-001 / LUX-CTRL-EVD-002 | Decision and outcome event tests |
| LUX-REQ-007 | Detect evidence tampering and chain breaks | LUX-CTRL-EVD-003 | Hash-chain verification and tampering test |
| LUX-REQ-008 | Preserve evidence and replay consumption across local restarts | LUX-CTRL-EVD-004 / LUX-CTRL-APR-002 | File ledger reopen and replay tests |
| LUX-REQ-009 | Authenticate actors with trusted Ed25519 public keys and explicit action scopes | LUX-CTRL-IDN-001 / LUX-CTRL-IDN-002 | Trusted identity, scope, revocation, actor-attribution tests |
| LUX-REQ-010 | Require signed approval bound to the exact decision and policy | LUX-CTRL-APR-001 | Signature, decision binding, policy binding, expiry tests |
| LUX-REQ-011 | Prevent approval replay, including concurrent and restarted requests | LUX-CTRL-APR-002 | In-memory and durable replay tests |
| LUX-REQ-012 | Do not persist raw payloads, private keys, signatures, or approval nonces | LUX-CTRL-DAT-001 | Payload-minimization test |
| LUX-REQ-013 | Disclose prototype limits and unimplemented features | LUX-CTRL-OPS-001 | README and implementation-status assertions |

## 3. Traceability lifecycle

`Requirement → Standard / Policy → Control → Procedure → Acceptance Test → Evidence → Verification Result`

The control catalog is the authoritative source for control identifiers and lifecycle status. The [Decision/Policy/Identity/Runtime Contract](../../architecture/Decision-Policy-Runtime-Contract.md) defines runtime acceptance criteria.

## 4. Compliance interpretation

A requirement is **implemented and verified** only when its mapped control is implemented and its acceptance test passes in the current CI run. A local test, a draft mapping, or a dashboard label alone is not proof of production compliance. Any missing evidence or failed test leaves the requirement open.

## 5. Maintenance

Mappings MUST be reviewed whenever a requirement, policy, control, procedure, or acceptance test changes. Retired identifiers remain traceable and MUST NOT be silently reused.
