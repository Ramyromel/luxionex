# Security Policy and Controls

## Supported Versions

Security fixes are developed against the maintained repository branch. Older
releases may not receive backported fixes; verify the status of a release before
using it in production.

## Reporting a Vulnerability

Do not report exploitable vulnerabilities in a public GitHub issue. Use GitHub
Security Advisories for private reporting where available. Include the affected
component, reproduction steps, impact, and a proof of concept when safe.

The project aims to acknowledge reports within 72 hours, reproduce and assess
valid findings, test mitigations, and coordinate disclosure after a fix is
available.

## Server-side secret handling

The following values are server-side configuration only. Never prefix them
with `NEXT_PUBLIC_`, place them in client components, return them in API
responses, or write them to logs:

- `LUXIONEX_API_TOKEN`: bearer credential required by the agent and trace API routes.
- `GITHUB_TOKEN`: GitHub API credential used by the GitHub service.
- `OPENAI_API_KEY`: OpenAI provider credential.
- `BINANCE_API_KEY` and `BINANCE_SECRET_KEY`: reserved server-side credentials.

Set secrets through the deployment platform's encrypted environment-variable
settings. Keep local values in ignored environment files. If a credential is
ever committed or exposed, revoke/rotate it; deleting the visible value is not
sufficient.

### Agent API token

Set `LUXIONEX_API_TOKEN` to a high-entropy secret of at least 32 characters.
The agent and trace endpoints fail closed when it is missing or shorter than
the minimum. Send it only in an `Authorization: Bearer <token>` header over
HTTPS. Do not put it in URLs, query strings, browser storage, or client bundles.

### GitHub token scope

Use the narrowest repository-scoped permissions required by enabled operations.
The Agent API currently requires repository metadata read access only. Keep
the token read-only. GitHub mutations are disabled in the application until
trusted actor identity, signed approvals, replay prevention, and durable
evidence are integrated and tested. Prefer a fine-grained repository-scoped
token over an account-wide classic token.

## Request and execution boundaries

- Agent requests require bearer authentication, JSON content type, and a
  bounded request body.
- The agent decision engine permits only explicitly listed GitHub operations.
- Connector execution is independently checked by the execution policy.
- OpenAI chat inputs are type- and size-validated; GitHub write operations are disabled.
- Trace ingestion accepts only event, source, and correlation ID fields;
  reads require authentication and storage is capped at 100 entries.
- CI uses read-only repository permissions, disables persisted checkout
  credentials, and has a bounded job duration.

## Operational limitations

The trace buffer is process-local and ephemeral; it is not a durable audit
ledger. The Binance service currently remains a stub and must not be treated
as a production market-data or trading integration. These controls do not
constitute an independent security audit or penetration test.


## Additional production controls

- API responses use `Cache-Control: no-store` and vary on Authorization.
- Vercel Firewall on the primary `luxionex` project limits requests under
  `/api/` to 20 requests per minute per client IP (fixed window; excess
  requests are denied).
- GitHub and OpenAI provider requests have bounded client timeouts.
- Server-only configuration modules are guarded with Next.js `server-only`.
- Application logs redact common credential fields and retain a bounded
  in-memory window. User prompts and task payloads are not logged by the
  planner or task bus.
- Event and trace history retains metadata only, not request/provider payloads.

The Vercel Firewall rule is a platform control, not a substitute for API
authentication. The API bearer token is a machine-to-machine credential; it is
not a per-user identity system and must never be exposed in browser code.


The current Agent API is intentionally read-only. Do not re-enable issue creation
or any other external mutation by changing only an allowlist entry. Mutation
support requires a complete approval path bound to the authenticated actor,
exact resource and payload digest, a one-time replay-protected approval, and
durable decision/outcome evidence before and after execution.
