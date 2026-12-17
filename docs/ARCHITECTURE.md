# LUXIONEX Architecture (Current Repository State)

**Status:** Engineering foundation under active development. This document describes the implementation on the branch containing this document; it is not a production-readiness certification.

## Execution boundaries

```text
HTTP POST /api/agent
  -> bearer authentication + bounded JSON parsing
  -> API action allowlist (DecisionEngine)
  -> ExecutiveAgent
  -> Router (strict connector.action parser)
  -> ConnectorManager
  -> PolicyEngine + ActionRegistry + MutationGate
  -> registered Connector
  -> provider service
```

The HTTP API and the in-process Runtime share ConnectorManager as the mandatory dispatch boundary. ConnectorManager checks that the action is registered and enabled, validates its payload through PolicyEngine, checks the decision's action identity, and verifies that the connector instance has not changed since preflight.

The Runtime validates the plan shape and size, reviews the plan, preflights every step before the first connector side effect, captures the connector instances, and then dispatches through ConnectorManager. A denied or unavailable step rejects the entire plan before execution begins.

## Current API capability

Only `github.repo` is exposed through `POST /api/agent`. The route requires a server-side `LUXIONEX_API_TOKEN` of at least 32 characters. The token is a shared service credential, not an end-user identity, tenant identity, or resource-level authorization system.

The route enforces JSON content type, a 16 KiB streaming body limit, strict request keys, API allowlisting, no-store response headers, and generic upstream failure responses.

The API is fail-closed when the token is absent or too short. It does not expose GitHub issue listing, OpenAI, Binance, or mutation actions through this HTTP endpoint.

## Policy and mutation controls

- `ActionRegistry` is the canonical connector/action inventory.
- `PolicyEngine` rejects unregistered, disabled, malformed, or invalid-payload actions.
- `MutationGate` is an immutable release gate; `MUTATION_EXECUTION_ENABLED` is `false`.
- GitHub's provider service independently refuses `createIssue`.
- The presence of an action definition does not mean that action is enabled for HTTP API use.

## Persistence and audit limitations

The current `main` branch does **not** contain a verified PostgreSQL/Neon persistence integration for runtime authorization or audit evidence. The trace endpoint stores a bounded, in-memory list of metadata fields in the current process only. It is not durable, tamper-evident, transactionally coupled to external actions, or an audit ledger.

No row-level security (RLS), tenant ownership model, durable idempotency store, or end-to-end identity/approval/evidence workflow is claimed by this branch.

## Runtime failure semantics

A connector exception or an explicit `ok: false` / `success: false` result is treated as a failed step. The runtime does not log request payloads as part of its policy decision path. Telemetry subscriber failures must not change authorization or connector outcomes.

## Deployment requirements and known limitations

- Configure `LUXIONEX_API_TOKEN`, `GITHUB_TOKEN`, `GITHUB_OWNER`, and `GITHUB_REPO` in the server environment before authenticated GitHub API operation.
- Do not expose provider credentials to browser/client bundles.
- Preview build success is not proof of live provider connectivity.
- This document does not claim production readiness, independent penetration-test completion, durable auditability, multi-tenant authorization, or database-backed policy enforcement.
