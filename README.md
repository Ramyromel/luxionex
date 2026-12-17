# LUXIONEX

**Sovereign Intelligence Platform**

LUXIONEX is an engineering foundation for autonomous-agent orchestration, connector execution, and server-side policy enforcement.

> **Current status: Foundation / Active Development. Not Production-Ready.**
>
> The repository contains working application and runtime components, but durable governance persistence, end-user identity, resource-level authorization, and a complete approval-to-evidence execution lifecycle are not yet verified on `main`.

## What is implemented in this branch

- Next.js App Router HTTP endpoints.
- Server-side bearer authentication and bounded JSON parsing for the Agent API.
- Explicit API action allowlist; only `github.repo` is currently exposed.
- Canonical connector ActionRegistry and PolicyEngine.
- ConnectorManager as the mandatory dispatch boundary for HTTP and Runtime paths.
- Runtime plan validation and full-plan policy preflight before connector side effects.
- Mutation release gate disabled; GitHub issue creation is independently refused by the provider service.
- Authenticated trace metadata endpoint with bounded, process-local retention.
- Regression tests and GitHub Actions verification workflow.

## Architecture

```text
HTTP API / Runtime
       |
       v
API allowlist / Runtime plan preflight
       |
       v
ExecutiveAgent / Router
       |
       v
ConnectorManager
       |
       v
PolicyEngine <---- ActionRegistry
       |
       v
MutationGate (disabled)
       |
       v
Connector -> Provider service
```

See [Architecture](docs/ARCHITECTURE.md) for the implemented execution boundaries and limitations.

## Security and governance status

- **API authentication:** shared service bearer token; not an end-user identity.
- **API exposure:** read-only `github.repo` only.
- **Internal connector policy:** registry, enablement, payload validation, and mutation gate.
- **Mutations:** disabled.
- **Database persistence:** PostgreSQL/Neon integration is not part of the current `main` implementation.
- **Audit evidence:** no durable, tamper-evident audit ledger is claimed. Trace entries are in-memory metadata only.
- **RLS / tenant authorization / durable idempotency:** not implemented or not verified.
- **Production readiness:** not established; independent penetration testing and operational validation remain outstanding.

Read the [Threat Model](docs/THREAT-MODEL.md), [API Contract](docs/API.md), and [Architecture Decision Records](docs/adr/).

## Repository structure

- `app/` — Next.js application and HTTP route handlers.
- `core/` — runtime, planning, routing, connector, and governance components.
- `docs/` — architecture, threat model, API contract, and ADRs.
- `tests/` — unit and regression tests.
- `.github/workflows/` — CI verification.

## Local development

Requirements: Node.js 20 or newer.

```bash
npm ci
npm run dev
```

Verification commands:

```bash
npm run typecheck
npm test
npm run build
npm audit --audit-level=low
```

## Server environment

The Agent API requires a server-side `LUXIONEX_API_TOKEN` of at least 32 characters. GitHub repository reads additionally require `GITHUB_TOKEN`, `GITHUB_OWNER`, and `GITHUB_REPO`.

Never place server credentials in `NEXT_PUBLIC_*` variables or commit them to the repository. Without the required API token, the Agent and Trace endpoints fail closed.

## Intellectual property

LUXIONEX is proprietary. Repository visibility does not grant any license or permission to reuse, redistribute, sublicense, or publish its contents. All rights are reserved unless expressly authorized in writing.

## Project status

- Platform stage: Foundation.
- Development status: Active.
- API: Restricted and evolving.
- Governance: Partial implementation; mutation execution disabled.
- Production certification: Not claimed.

---

**Engineering Autonomous Intelligence**
