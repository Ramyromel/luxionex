# LUXIONEX Verification Procedure

- ID: LUX-PROC-VER-001
- Version: 0.2
- Status: Draft — foundational verification procedure
- Authority: Enterprise Constitution → Governance Framework → Verification Standard

## 1. Purpose

Define a repeatable process for planning, executing, reviewing, and documenting verification activities.

## 2. Canonical authority

This procedure MUST follow the single hierarchy in the [Architecture and Governance Model](../../architecture/Architecture-Governance-Model.md):

`Enterprise Constitution → Governance Framework → Standards → Policies → Controls → Procedures → Specifications → Templates`

This procedure does not create or reorder authority.

## 3. Roles

- **Verification owner:** plans the verification and records its result.
- **Control owner:** supplies implementation details and addresses findings.
- **Reviewer:** checks evidence and acceptance criteria; independence is required for critical controls where feasible.
- **Governance authority:** accepts residual risk and approves formal exceptions.

## 4. Verification workflow

1. Identify requirement and control IDs.
2. Confirm control status and acceptance criteria.
3. Identify the code path or operational process under test.
4. Execute the prescribed test or inspection.
5. Capture commit SHA, test command, tool/runtime version, exit status, and output.
6. Verify evidence completeness and integrity.
7. Record pass/fail/partial/not-applicable with rationale.
8. Open corrective action for each failed criterion.
9. Re-run verification after remediation.

## 5. Mandatory acceptance rules

- A deny test MUST assert the executor/side effect call count is zero.
- An allow test MUST assert the executor is invoked exactly once and only after authorization.
- Evidence tests MUST validate event sequence and hash integrity.
- Tests authored but not executed are labelled **pending**, not passed.
- Production readiness cannot be inferred from unit tests alone.

## 6. Verification record

Each record SHOULD include verification ID, requirement IDs, control IDs, scope, method, acceptance criteria, commit SHA, workflow run URL, execution date, result, findings, and reviewer.

## 7. References

- [Verification Governance Standard](../../standards/core/Verification-Governance-Standard.md)
- [Executable Control Standard](../../standards/core/Executable-Control-Standard.md)
- [Requirement-Control Mapping](../../controls/core/Requirement-Control-Mapping.md)
- [Runtime Evidence Standard](../../standards/core/Runtime-Evidence-Standard.md)
