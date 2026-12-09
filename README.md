# LUXIONEX

LUXIONEX is an evolving governance framework for architecture, security, risk, evidence, and responsible system change. This repository contains the governance document library, a Next.js portal, and an **experimental, fail-closed governance enforcement prototype**. It is not a production AI runtime or autonomous-agent platform.

## Canonical governance hierarchy

All governance artifacts use one authority order:

**Enterprise Constitution → Governance Framework → Standards → Policies → Controls → Procedures → Specifications → Templates**

The hierarchy and conflict-resolution rules are defined in [Architecture and Governance Model](docs/source/architecture/Architecture-Governance-Model.md). Lower layers implement or clarify higher layers; they cannot override them. Templates do not create authority.

## Enforcement architecture

The experimental runtime separates four responsibilities:

1. **Decision Engine** — validates and normalizes a request, creates the exact decision ID and payload digest; it does not authorize or execute. Caller-supplied actor labels are not authentication.
2. **Policy Engine** — applies explicit policy rules and returns an allow/deny decision with reasons, policy version, and control IDs. The default action allowlist is read-only and restrictive.
3. **Trusted Identity and Approval** — verifies an Ed25519 signature from a public key provisioned in the trusted identity registry. The approval binds the exact decision ID, request ID, action, resource, payload digest, policy version, audience, and expiry.
4. **Agent Runtime** — atomically consumes the approval nonce once, records the decision, verifies evidence integrity, and invokes an injected executor only after all gates pass.

The executor actor is derived from the verified key identity, never from the request's actor field. Replay consumption is recorded in the same evidence chain. A previously consumed approval cannot be reused, including after a process restart with the local file ledger.

See [Decision/Policy/Runtime Contract](docs/source/architecture/Decision-Policy-Runtime-Contract.md), [Identity and Signed Approval Standard](docs/source/standards/core/Identity-and-Approval-Standard.md), [Runtime Evidence Standard](docs/source/standards/core/Runtime-Evidence-Standard.md), [Control Catalog](docs/source/controls/core/Control-Catalog.md), and [Requirement-Control Mapping](docs/source/controls/core/Requirement-Control-Mapping.md).

## Repository layout

- `app/` — Next.js governance portal.
- `docs/source/` — governance documents, organized by artifact type.
- `src/governance/` — experimental decision, policy, identity, approval, runtime, control, and evidence modules.
- `tests/governance/` — executable policy-gate, identity, replay, and evidence-integrity tests.
- `docs/IMPLEMENTATION-STATUS.md` — implemented versus planned capabilities.
- `SECURITY.md` — vulnerability reporting guidance.

## Current implementation boundary

The default policy allows only `github.repository.read` and `github.issues.list`; this repository does not ship production GitHub adapters. Mutating actions are denied. Every policy-allowed operation also requires a valid signed approval from a trusted Ed25519 identity with an explicit action scope. The default runtime has an empty identity registry and therefore fails closed until trusted public keys are provisioned by the deployment.

The local JSONL evidence ledger persists decisions and one-time approval consumption across restarts. It is hash-chained and serialized across cooperating local writers, but it is not WORM storage and does not provide distributed replay protection. Identity enrollment is static trusted configuration; authenticated administration, durable revocation distribution, key custody/KMS/HSM integration, key rotation, multi-party approval, remote evidence anchoring, and production operations are not implemented.

Do not interpret a policy allow as proof that an external action ran. Passing tests does not establish production readiness. See [Implementation Status](docs/IMPLEMENTATION-STATUS.md).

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
- Keep private signing keys outside the repository and runtime process.
- Never treat a caller-supplied actor label or approval flag as proof of identity or consent.
- Record decision, approval-consumption, and outcome evidence without storing secrets or raw payloads.
- Clearly label prototypes, missing integrations, and unverified claims.
- A passing unit test suite does not establish production readiness.
