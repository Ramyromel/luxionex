# LUXIONEX Repository Architecture Review — 2026-12-17

## Review status

- Repository: `Ramyromel/luxionex`
- Review branch: `fix/governance-portal-conflicts`
- Review baseline: `3b7b1f6a7131af4fcb3bf7096b5c74c37b77582a`
- Main baseline: `d57e72465d5991bfb49ceabac23add205fd3d3d2`
- Scope: repository structure, TypeScript application, API routes, execution paths, tests, governance documentation, dependency state, pull-request topology, and deployment/release disclosures.
- This is a source-based engineering review, not a penetration test, independent audit, or production-readiness certification.

The review uses evidence labels:
- **VERIFIED** — directly confirmed in repository metadata, source, tests, or CI.
- **DERIVED** — conclusion based on multiple verified source facts.
- **OPEN GAP** — missing implementation or verification.
- **NOT APPROVED** — must not be represented as production-ready.

## Executive assessment

LUXIONEX has a working Next.js portal, bounded authenticated HTTP routes, read-only GitHub access, server-side provider boundaries, a test suite, and a restrictive internal execution policy. The current branch is materially safer than the older application baseline.

The main obstacle to the next engineering level is architectural coherence, not a shortage of modules. Several overlapping subsystems exist, some modules are placeholders, the normative documentation hierarchy is not consistently applied, and the experimental signed-approval/evidence work is not integrated into the deployed application's execution path.

**Release decision: NOT APPROVED for production.** The release blockers documented in `README.md` and `SECURITY.md` remain applicable.

## Verified application controls

The current application source contains:

- Bearer authentication for Agent and Trace API routes.
- A minimum API-token length check, strict JSON content type, streamed body limits, strict UTF-8 decoding, and bounded response caching behavior.
- An Agent API decision allowlist restricted to `github.repo`.
- Server-only guards for secret-bearing provider and runtime modules.
- A GitHub service that initializes its client lazily and exposes repository metadata and issue listing; its mutation method explicitly returns a disabled result.
- An internal execution policy with explicit connector/action allowlisting and payload validation.
- Runtime preflight of all plan steps before the first connector call.
- Bounded in-memory logging, event history, and trace history; common credential fields and token formats are redacted.
- A Binance adapter that explicitly reports that the integration is not implemented.
- CI for dependency installation, lint, type-check, tests, production build, and `npm audit`.

These controls are source-level findings. They do not establish a live production deployment or independent security assurance.

## Findings and engineering actions

### F-01 — Multiple execution-policy authorities

**Status:** PARTIALLY MITIGATED; OPEN ARCHITECTURE WORK

The repository contains two distinct decision engines:

- `core/engine/DecisionEngine.ts` — the Agent API route allowlist, currently limited to `github.repo`.
- `core/decision/DecisionEngine.ts` — the internal connector policy for GitHub, OpenAI, and the disabled Binance stub.

The Router, Runtime, Agent API, and ConnectorManager had separate execution paths. This creates a policy-drift risk if a new connector action is added to one layer but not the others.

**Action taken on the review branch:**
- ConnectorManager now performs policy evaluation before connector invocation.
- Router now routes connector calls through ConnectorManager.
- Runtime now executes through ConnectorManager after full-plan preflight.
- Runtime binds execution to the exact connector instance captured during preflight, rejecting a registry replacement between preflight and execution.
- Runtime rejects a plan step whose declared type does not match its connector/action pair.
- Added tests for policy denial, connector-instance binding, and type mismatch.

**Remaining gap:** The API-level allowlist and internal connector policy remain separate by design. The next architecture phase should define one machine-readable action registry with explicit API exposure, internal permissions, payload schemas, risk class, and control/test references. The API should remain a strict subset of the internal capabilities.

### F-02 — Experimental identity, approval, and evidence work is not integrated

**Status:** OPEN GAP; KEEP EXTERNAL MUTATIONS DISABLED

PRs #6–#8 contain a separate JavaScript governance prototype with:
- default-deny policy evaluation;
- trusted Ed25519 identities and action scopes;
- signed approvals bound to decision/request/action/resource/payload digest/policy version;
- one-time approval consumption;
- a hash-chained evidence ledger;
- a local JSONL persistence adapter and corresponding tests.

The prototype is not wired into `app/api/agent`, `Router`, or the production connector path. Its implementation-status document correctly discloses that identity enrollment is static, revocation is in-process, key custody/KMS is absent, and local storage is not WORM or distributed.

The file ledger is a local-filesystem adapter. It must not be treated as durable production storage on a serverless deployment where local files are not a shared durable database. It also has no externally anchored chain head, no distributed lock, and no demonstrated bounded ledger size/retention policy.

**Decision:** Do not merge PRs #6–#8 into the application as a single feature or enable external mutations. First select the deployment-compatible durable storage and identity/key-management model, then integrate the approval contract behind the existing read-only boundary.

### F-03 — Normative hierarchy is not fully authoritative

**Status:** OPEN DOCUMENTATION GAP

The Enterprise Constitution and Governance Framework describe this hierarchy:

`Constitution → Framework → Standards → Policies → Controls → Procedures → Specifications → Templates`

However, `docs/source/procedures/core/Verification-Procedure.md` lists Verification Specification and Control Specification as parent authority before the procedure. That ordering conflicts with the declared layer order. `docs/source/meta/Normative-Precedence.md` is empty, so the repository has no populated authoritative conflict-resolution document.

**Action required:** Populate Normative Precedence with one canonical hierarchy, conflict-resolution rules, artifact status semantics, and rules for supersession. Update every document's Parent/Authority section to match it. Add an automated documentation check for layer order and broken references.

### F-04 — Control catalog and requirement mapping are descriptive, not yet executable on the active branch

**Status:** OPEN GAP

On the active application branch, `Control-Catalog.md` defines what a control should contain but does not provide a populated set of stable control records, enforcement points, acceptance criteria, and test references. `Requirement-Control-Mapping.md` defines the expected mapping fields but does not contain a concrete requirement-to-control mapping.

PRs #6–#8 add a machine-readable control catalog and test references on their own stacked branch. That is useful source material, but those records currently describe the separate governance prototype rather than the active TypeScript application.

**Action required:** Create a single source of truth for control IDs and map each control to an actual enforcement point and test in the active codebase. Do not label a control implemented merely because a design document or unrelated test exists.

### F-05 — Placeholder and duplicate module inventory

**Status:** OPEN CLEANUP / ARCHITECTURE GAP

At review baseline `3b7b1f6`, 45 of 173 tracked file blobs were empty. Examples include:
- empty `core/task-bus/TaskBus.ts`;
- empty workflow modules under `core/workflows/`;
- empty type modules under `core/types/` and `types/`;
- empty service placeholders;
- empty governance documents and templates;
- empty `Normative-Precedence.md`.

The tree also contains overlapping implementations:
- `core/events/EventBus.ts` and `core/intelligence/events/EventBus.ts`;
- `core/memory/store.ts` and `core/intelligence/memory/MemoryStore.ts`;
- `core/decision/DecisionEngine.ts` and `core/engine/DecisionEngine.ts`;
- multiple service/connector/manager layers.

Some may be intentional prototypes, but they are not a single coherent architecture. Empty files should be either implemented, removed, or explicitly designated as planned interfaces; duplicate implementations should be consolidated only after call-site and compatibility analysis.

### F-06 — TaskBus reported success without dispatch

**Status:** FIXED ON REVIEW BRANCH

The previous `TaskBus.dispatch` returned `success: true` and echoed the task even though it did not enqueue, persist, schedule, or execute anything.

It now returns `ok: false`, `status: "not_implemented"`, a task ID, and a stable reason code. It does not echo the task payload. Tests now assert that no false success or payload echo occurs.

### F-07 — Runtime status was incorrect under concurrency

**Status:** FIXED ON REVIEW BRANCH

The previous Runtime set its shared status to `idle` whenever any invocation completed. With overlapping invocations, the first completion could report `idle` while another execution remained active.

Runtime now tracks active invocation count and remains `running` until the final active invocation completes. A concurrent execution test covers this behavior.

### F-08 — Dashboard implied live health without live telemetry

**Status:** FIXED ON REVIEW BRANCH

The old `/dashboard` page presented hard-coded agent states and described them as real-time status. No live telemetry source was connected to that page.

It now identifies itself as a static architecture/implementation-status view, uses prototype/planned/stub/not-connected labels, and describes connector implementation scope without claiming live health.

### F-09 — CI duplicated work for the same source branch

**Status:** MITIGATION ADDED; VERIFY ON FINAL CI RUN

The workflow listened to both push and pull-request events. Its original concurrency group used `github.ref`, which differs between a branch push and a pull-request merge ref, so the same source update could start two verification jobs.

The concurrency key now uses `github.head_ref || github.ref_name` so push and pull-request events for the same source branch share a group. Verify that the final workflow run completes successfully on the exact final branch head.

### F-10 — Snyk PR #12 is stale and unsafe to merge as-is

**Status:** DO NOT MERGE

PR #12 states that Snyk could not update `package-lock.json`. Its proposed manifest is based on an older dependency baseline:
- it proposes Next.js `^16.2.11`, while the active branch lockfile resolves Next.js `16.5.2`;
- it proposes Vitest `^4.0.0`, while the active branch resolves Vitest `5.1.2`;
- it removes the current ESLint dependencies and changes the lint script to `next lint`, which is not the configured Next.js 16 lint workflow.

The active branch's prior CI run reported `npm audit --audit-level=low` success. A new Snyk result for the exact active lockfile remains unverified.

**Action required:** Do not merge PR #12. Obtain a fresh scan against the exact current lockfile and update the lockfile through a reproducible package-manager operation, not by merging the stale manifest-only PR.

### F-11 — Unused Binance SDK dependency

**Status:** OPEN DEPENDENCY CLEANUP

Repository code search found `@binance/connector` only in `package.json` and `package-lock.json`; the current Binance implementation is an explicit stub and does not import the SDK.

Removing the unused package would reduce dependency surface, but the lockfile must be regenerated and verified with `npm ci`, tests, build, and audit. Do not edit the lockfile manually.

### F-12 — Repository visibility and proprietary ownership

**Status:** VERIFIED; OWNER DECISION REQUIRED FOR ANY VISIBILITY CHANGE

GitHub repository metadata reports the repository as public and forkable. The repository's LICENSE and README describe LUXIONEX as proprietary and grant no general reuse or redistribution permission.

This is a deliberate exposure boundary: public visibility makes the source readable even when reuse is restricted by the license. Repository visibility was not changed during this review.

### F-13 — Branch protection is not established

**Status:** OPEN PLATFORM GOVERNANCE GAP

GitHub branch metadata reports the listed branches, including `main`, as unprotected. The connected integration could not read the branch-protection endpoint due to insufficient integration permissions, so required status checks and enforcement cannot be claimed.

The CI workflow has read-only permissions, but CI alone does not prevent an unreviewed direct push or merge. Enable branch protection/required checks through an authorized GitHub administration path before production release.

### F-14 — Content Security Policy is absent

**Status:** OPEN SECURITY HARDENING GAP

`next.config.ts` sets several security headers, including HSTS, frame denial, MIME sniffing protection, referrer policy, and permissions policy. It does not define a Content-Security-Policy.

A CSP should be designed and tested against Next.js scripts, styles, and the dashboard's inline style usage. Do not add a restrictive policy without validating the production build and browser behavior.

### F-15 — Process-local trace storage is not an audit ledger

**Status:** DOCUMENTED LIMITATION; OPEN PRODUCTION REQUIREMENT

The Trace API stores at most 100 entries in process memory. Runtime logs/events are also bounded in-memory structures. They are useful diagnostics, not durable, shared, tamper-resistant audit evidence.

The signed-approval prototype's local file ledger does not solve this for a serverless deployment. Production evidence requires a shared durable backend, explicit retention/backup, access control, integrity verification, and recovery tests.

### F-16 — Public API identity is machine-token authentication only

**Status:** DOCUMENTED LIMITATION; OPEN BEFORE ANY MUTATION

Agent and Trace APIs share a machine-to-machine bearer token. This does not establish a human or service actor identity, per-actor permissions, approval authority, or non-repudiation. The Agent API remains read-only. Do not enable mutations by adding an operation to an allowlist.

## Pull-request and branch topology

- PR #5 is an older portal branch based on an earlier `main` commit and currently reports mergeability conflict.
- PR #6 targets PR #5's head branch.
- PR #7 targets PR #6's head branch.
- PR #8 targets PR #7's head branch.
- The PRs #6–#8 are intentionally stacked. They are not independent candidates for merging into `main`.
- The feature branches are divergent from the current `main` baseline. Rebase/retarget and rerun verification in order; do not merge around the stack.
- PR #11 is the active security/portal baseline against `main`. Keep it in draft until the final branch-head CI, review, and release gates are complete.
- PR #12 is the stale Snyk dependency PR described in F-10.

## Prioritized next engineering phases

### Phase A — Architecture and execution contract
1. Define one machine-readable action registry and control mapping.
2. Make the API allowlist a strict subset of the same policy model.
3. Remove unused/duplicate execution paths after call-site review.
4. Specify plan dependency semantics; until implemented, reject dependency-bearing plans rather than silently ignoring them.
5. Define consistent failure/result schemas across Router, Runtime, connectors, and APIs.

### Phase B — Governance documentation and evidence mapping
1. Populate Normative Precedence.
2. Resolve all authority-order conflicts.
3. Populate stable requirement and control records.
4. Link each implemented control to its exact source enforcement point and acceptance test.
5. Distinguish designed, implemented, tested, independently reviewed, and production-enabled states.

### Phase C — Approval and durable evidence integration
1. Select a shared durable database suitable for the deployment environment.
2. Define authenticated identity enrollment, key custody, rotation, revocation, and recovery.
3. Integrate signed approval into the existing Agent API and connector execution boundary.
4. Add distributed one-time replay protection and externally verifiable evidence integrity.
5. Keep external mutations disabled until the end-to-end tests pass against the actual storage model.

### Phase D — Production assurance
1. Configure encrypted production secrets.
2. Enable branch protection and required CI checks.
3. Add and validate CSP, monitoring, alerts, backup, and incident-response procedures.
4. Obtain a fresh independent dependency scan and independent security review.
5. Deploy only after the final exact commit passes CI and live HTTP smoke tests.

## Changes made during this review

The following changes were made on `fix/governance-portal-conflicts` and are subject to final CI verification:

- ConnectorManager is now the shared connector invocation boundary for Router and Runtime.
- Policy is re-evaluated at invocation time; Runtime also verifies that the connector instance is unchanged since preflight.
- Runtime rejects mismatched operation type/connector/action declarations.
- Runtime status accounts for concurrent runs.
- TaskBus no longer reports success for an unimplemented dispatch.
- Dashboard copy no longer claims live agent health.
- Landing-page copy distinguishes governance design from verified implementation.
- CI concurrency groups push and pull-request runs by source branch.
- Tests cover the new policy, preflight binding, task-bus disclosure, dashboard-independent runtime status, and concurrency behavior.

No changes were made to `main`, no PR was merged, no production deployment was attempted, and no repository visibility or secret configuration was changed.
