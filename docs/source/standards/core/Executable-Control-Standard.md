# LUXIONEX Executable Control Standard

- ID: LUX-STD-CTRL-001
- Version: 0.1
- Status: Draft — implementation baseline
- Authority: Enterprise Constitution → Governance Framework

## 1. Purpose

Define how a governance control becomes measurable, testable, and traceable. A control is not implemented merely because a document describes it; implementation requires an executable mechanism, acceptance criteria, and passing verification evidence.

## 2. Required control fields

Every control MUST define: unique ID, domain, objective, enforcement point, acceptance criteria, evidence output, owner, lifecycle status, and verification method.

## 3. Status vocabulary

- **implemented** — executable mechanism exists and its acceptance test passes in CI.
- **partial** — a mechanism exists but one or more acceptance criteria are unmet.
- **planned** — design or documentation only; no executable mechanism.
- **blocked** — implementation depends on a documented unresolved dependency or decision.
- **retired** — no longer applicable; retained for historical traceability.

Status MUST NOT be inferred from prose, dashboard labels, or unrelated tests.

## 4. Acceptance rules

- Every implemented control MUST map to at least one test.
- Deny controls MUST prove the protected side effect did not occur.
- Evidence controls MUST verify record creation and integrity.
- Untested controls remain partial or planned.
- A control failure blocks the associated workflow; it is not downgraded to a warning.

## 5. Control source

Machine-readable registry: `src/governance/control-catalog.mjs`. Human-readable catalog: [Control Catalog](../../controls/core/Control-Catalog.md). Changes MUST be reviewed together.
