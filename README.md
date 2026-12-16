# LUXIONEX

**Proprietary software project**  
**Author / project owner:** Ibrahim Ghonem  
**Status:** Active engineering — production release not yet approved.

LUXIONEX is a Next.js / TypeScript governance portal with experimental agent, routing, connector, and policy modules. The repository contains both implemented application code and incomplete or experimental components. A module's presence is not proof that its capability is production-ready.

## Verified application scope

The current application includes:

- A server-rendered governance portal.
- A machine-to-machine Agent API protected by a server-side bearer token.
- Bounded JSON request parsing, explicit route allowlisting, and read-only GitHub access through the Agent API.
- An authenticated Trace API with a small process-local buffer.
- Server-only OpenAI and GitHub integration modules.
- A Binance placeholder that explicitly reports that it is not implemented.
- CI checks for dependency installation, TypeScript, tests, production build, and npm dependency audit.

## Security and execution boundaries

- `POST /api/agent` requires `LUXIONEX_API_TOKEN` (at least 32 characters), JSON content, and a request body no larger than 16 KiB.
- The Agent API currently permits only the `github.repo` read operation.
- GitHub mutations are deliberately disabled until trusted actor identity, signed approvals, replay protection, and durable evidence are integrated and verified end to end.
- `/api/trace` requires the same bearer token. Its body is limited to 4 KiB and its process-local buffer is capped at 100 entries. It is not a durable audit ledger.
- The primary Vercel project has an active firewall rule limiting `/api/` traffic to 20 requests per minute per client IP.
- API responses are marked non-cacheable. Application security headers are configured in `next.config.ts`.
- The bearer token is a machine-to-machine credential, not a user identity system. Never expose it in browser code, URLs, or client storage.

See [SECURITY.md](SECURITY.md) for the operational security controls and [docs/engineering/PRODUCTION-READINESS-REVIEW-2026-12-16.md](docs/engineering/PRODUCTION-READINESS-REVIEW-2026-12-16.md) for the source-based release review.

## Environment configuration

Copy `.env.example` to `.env.local` for local development and fill only the values needed by the feature being tested.

| Variable | Purpose |
|---|---|
| `LUXIONEX_API_TOKEN` | Required by Agent and Trace API routes; use a high-entropy secret of at least 32 characters. |
| `GITHUB_TOKEN` | Fine-grained GitHub token for server-side repository reads. |
| `GITHUB_OWNER` | GitHub owner or organization containing the target repository. |
| `GITHUB_REPO` | Target GitHub repository name. |
| `OPENAI_API_KEY` | Optional; required only for the internal OpenAI connector. |
| `BINANCE_API_KEY`, `BINANCE_SECRET_KEY` | Not currently used; Binance remains a disabled placeholder. |

Do not commit real environment files or secrets. Configure production values through the deployment platform's encrypted environment-variable settings. Rotate any credential that has been exposed.

## Development

Requirements: Node.js 22.x and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Verification commands:

```sh
npm run typecheck
npm test
npm run build
npm audit --audit-level=low
```

The GitHub Actions workflow runs these checks on the configured development branch and pull requests to `main`. Check the run for the exact commit before treating it as verified.

## Current release blockers

The application must not be described as production-ready until all of the following are complete:

1. A successful CI run on the final release commit.
2. Production environment variables are configured and validated without exposing their values.
3. A successful Vercel production deployment and a live HTTP smoke test.
4. A decision on branch protection and required status checks.
5. A current dependency security scan beyond npm audit, including resolution of Snyk findings.
6. End-to-end integration of trusted identity, signed approvals, replay prevention, and durable evidence before enabling external mutations.
7. Independent security review and operational backup, monitoring, and incident-response procedures.

The connected Vercel project currently has no environment variables configured, and recent deployment attempts have been blocked by the account's deployment-rate limit. This is an external release blocker, not evidence of a successful production deployment.

## Intellectual property

LUXIONEX is proprietary. Original project materials are reserved by their applicable rights holders. No general permission to reuse, modify, or redistribute those materials is granted. Third-party components remain governed by their own licenses.

See [LICENSE](LICENSE).

## Author

Ibrahim Ghonem  
Founder — LUXIONEX
