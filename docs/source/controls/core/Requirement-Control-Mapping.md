# LUXIONEX Requirement-Control Mapping

- ID: LUX-MAP-REQ-001
- Version: 0.2
- Status: Draft — executable baseline mapping
- Authority: Enterprise Constitution → Governance Framework → Standards

## 1. Mapping rules

Each requirement MUST map to one or more uniquely identified controls. Each implemented control MUST map to an acceptance test and evidence output. A requirement without an implemented control remains a gap; mapping alone does not establish compliance.

## 2. Requirement-to-control matrix

| Requirement ID | Requirement / acceptance expectation | Control ID | Verification evidence |
|---|---|---|---|
| LUX-REQ-001 | Reject requests missing actor, action, or resource | LUX-CTRL-REQ-001 | Invalid-request test; decision denial record |
| LUX-REQ-002 | Assign stable request and decision identifiers and digest | LUX-CTRL-DEC-001 | Runtime evidence records |
| LUX-REQ-003 | Deny actions absent from the explicit allowlist | LUX-CTRL-POL-001 | Unknown-action test; executor call count = 0 |
| LUX-REQ-004 | Deny state-changing actions by default | LUX-CTRL-POL-002 | Mutation test; executor call count = 0 |
| LUX-REQ-005 | Execute only after matching policy authorization and valid evidence integrity | LUX-CTRL-EXE-001 | Authorization-binding test; executor call count = 0 on mismatch |
| LUX-REQ-006 | Record each allow/deny decision | LUX-CTRL-EVD-001 | Decision event and policy reason codes |
| LUX-REQ-007 | Record blocked, executed, and failed outcomes | LUX-CTRL-EVD-002 | Outcome event tests |
| LUX-REQ-008 | Detect evidence tampering and chain breaks | LUX-CTRL-EVD-003 | Hash-chain verification and tampering test |
| LUX-REQ-009 | Do not place raw payloads or outputs in evidence | LUX-CTRL-DAT-001 | Payload-minimization test |
| LUX-REQ-010 | Disclose prototype limits and unimplemented features | LUX-CTRL-OPS-001 | README and implementation-status assertions |

## 3. Traceability lifecycle

`Requirement → Standard / Policy → Control → Procedure → Acceptance Test → Evidence → Verification Result`

The control catalog is the authoritative source for control identifiers and lifecycle status. The [Decision/Policy/Runtime Contract](../../architecture/Decision-Policy-Runtime-Contract.md) defines runtime acceptance criteria.

## 4. Compliance interpretation

A requirement is **implemented and verified** only when its mapped control is implemented and its acceptance test passes in the current CI run. A local test, a draft mapping, or a dashboard label alone is not proof of production compliance. Any missing evidence or failed test leaves the requirement open.

## 5. Maintenance

Mappings MUST be reviewed whenever a requirement, policy, control, procedure, or acceptance test changes. Retired identifiers remain traceable and MUST NOT be silently reused.
