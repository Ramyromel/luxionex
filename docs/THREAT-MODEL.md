# LUXIONEX Threat Model (Current Scope)

**Status:** Initial threat model for the implemented API and connector dispatch boundary. This is not an independent security assessment.

## Assets

- Server-side `LUXIONEX_API_TOKEN`.
- GitHub provider token and configured repository identity (`GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`).
- Repository metadata returned by the GitHub provider.
- OpenAI/Binance credentials configured for other server-side components.
- Runtime integrity: action registry, policy implementation, connector registry, and mutation gate.
- Trace metadata held in process memory.

## Trust boundaries

1. Internet client to Next.js route.
2. API route to DecisionEngine/API action allowlist.
3. Router/Runtime to ConnectorManager.
4. ConnectorManager to provider connector/service.
5. Application process to external provider APIs.

The bearer token authenticates possession of one shared service secret. It does not identify an individual user, establish tenant membership, or authorize access to arbitrary resources.

## Threat actors

- Unauthenticated internet clients.
- A client possessing an invalid, expired, leaked, or guessed service token.
- An authenticated but untrusted client attempting to expand the request shape or action surface.
- A compromised or malicious in-process module attempting to bypass ConnectorManager.
- A compromised provider credential or external provider account.

## Current controls

- Fail-closed API behavior when the service token is not configured.
- SHA-256 digest comparison with constant-time byte comparison for bearer-token verification.
- JSON content-type enforcement and streaming request-size limits.
- Strict API request shape and explicit API action allowlist.
- Canonical ActionRegistry and PolicyEngine checks at ConnectorManager.
- Full-plan preflight and connector-instance binding in Runtime.
- Mutations disabled by an immutable release gate and a second GitHub-service-level refusal.
- Trace route authentication, bounded metadata schema, and bounded in-memory retention.
- No-store responses and no logging of connector payloads in the execution gate.

## Explicit non-goals / unimplemented controls

- No end-user or tenant identity model.
- No per-resource ownership authorization or RLS.
- No durable idempotency-key storage.
- No PostgreSQL/Neon-backed audit ledger on current `main`.
- No tamper-evident durable trace store.
- No complete Identity -> Approval -> Mutation -> Evidence transaction.
- No claim that every internal module is sandboxed against malicious in-process code.
- No independent penetration test is represented by these controls.

## Abuse cases and required behavior

| Abuse case | Required behavior | Verification |
|---|---|---|
| Missing/short API token | Return 503 and execute nothing | API route test |
| Invalid bearer token | Return 401 before body parsing | API route test |
| Non-JSON request | Return 415 | API route test |
| Oversized body | Return 413, including chunked bodies | bounded-reader/API test |
| Malformed JSON or invalid UTF-8 | Return 400 | API route test |
| Unknown/non-API action | Deny before connector invocation | API route test |
| Client supplies role/actor/extra fields | Reject request shape; never trust client-supplied privilege | API route test |
| Mutation request | Deny before connector invocation | Policy and API tests |
| Unregistered or disabled action | Deny before connector invocation | Policy test |
| Connector changes after preflight | Deny before dispatch | ConnectorManager test |
| Any Runtime plan step is denied | Reject whole plan before first side effect | Runtime preflight test |
| Trace read/write without token | Return 401 | Trace route test |

## Residual risks

The shared bearer token is a coarse service credential. Anyone who obtains it can invoke the single exposed read-only repository metadata action. Credential rotation, per-client identity, resource-specific authorization, rate limiting, provider permission minimization, secret-management controls, and independent operational review remain deployment-level requirements.

The trace buffer is process-local and volatile. It must never be represented as a durable audit log.
