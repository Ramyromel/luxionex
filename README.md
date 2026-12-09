# LUXIONEX

LUXIONEX is an evolving governance framework for architecture, security, risk, evidence, and responsible system change. This repository contains the governance document library, a Next.js portal, and an **experimental, fail-closed governance enforcement prototype**. It is not a production AI runtime or autonomous-agent platform.

## Canonical governance hierarchy

All governance artifacts use one authority order:

**Enterprise Constitution → Governance Framework → Standards → Policies → Controls → Procedures → Specifications → Templates**

The hierarchy and conflict-resolution rules are defined in [Architecture and Governance Model](docs/source/architecture/Architecture-Governance-Model.md). Lower layers implement or clarify higher layers; they cannot override them. Templates do not create authority.

## Enforcement architecture

The experimental runtime separates three responsibilities:

1. **Decision Engine** — validates and normalizes a request; it does not authorize or execute.
2. **Policy Engine** — applies explicit policy rules and returns an allow/deny decision with reasons and control IDs. The default is deny unless an action is explicitly allowlisted.
3. **Agent Runtime** — records the decision, blocks denied requests, and invokes an injected executor only after an explicitly bound allow decision.

Every processed request produces decision and outcome evidence. Evidence records include payload digests and a SHA-256 hash chain; raw payloads and executor results are not stored in the ledger.

See [Decision/Policy/Runtime Contract](docs/source/architecture/Decision-Policy-Runtime-Contract.md), [Control Catalog](docs/source/controls/core/Control-Catalog.md), [Requirement-Control Mapping](docs/source/controls/core/Requirement-Control-Mapping.md), and [Runtime Evidence Standard](docs/source/standards/core/Runtime-Evidence-Standard.md).

## Repository layout

- `app/` — Next.js governance portal.
- `docs/source/` — governance documents, organized by artifact type.
- `src/governance/` — experimental decision, policy, runtime, control, and evidence modules.
- `tests/governance/` — executable policy-gate and evidence-integrity tests.
- `docs/IMPLEMENTATION-STATUS.md` — implemented versus planned capabilities.
- `SECURITY.md` — vulnerability reporting guidance.

## Current implementation boundary

The default policy allows only `github.repository.read` and `github.issues.list`; this repository does not currently ship production GitHub adapters. Mutating actions are denied. The evidence ledger is process-local memory, not durable audit storage. Actor labels are caller-supplied and are not authenticated. External connectors, durable storage, signed approvals, key management, deployment hardening, and production operations are not implemented.

Do not interpret a policy allow as proof that an external action ran. See [Implementation Status](docs/IMPLEMENTATION-STATUS.md).

## Run locally

Requires Node.js 22.x and npm.

```bash
npm ci
npm run dev
```

Run governance tests and static type checks:

```bash
npm test
npm run typecheck
npm run build
```

## Contribution and verification rules

- Keep the canonical hierarchy and references consistent.
- Every control marked implemented must have an executable enforcement point and acceptance test.
- Denial tests must assert that the executor/side effect was not invoked.
- Record decision and outcome evidence; do not store secrets or raw payloads.
- Clearly label prototypes, missing integrations, and unverified claims.
- A passing unit test suite does not establish production readiness.
