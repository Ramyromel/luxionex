# Production Readiness Review — 2026-12-16

## Scope and evidence discipline

This review covers the application code and security changes on
`fix/governance-portal-conflicts`. It is a source-based engineering review,
not a penetration test, independent audit, or production-readiness certificate.
Claims below distinguish implemented controls from external release blockers.

## Implemented controls on this branch

### Secrets and server/client boundary

- `core/services/env.ts` imports Next.js `server-only` and keeps provider
  credentials in server-side configuration.
- GitHub service, OpenAI connector, connector registration modules,
  ExecutiveAgent, and Runtime are guarded as server-only modules.
- GitHub client initialization is lazy; missing `GITHUB_TOKEN` fails closed.
- GitHub and OpenAI client requests have explicit timeouts.
- `.env.example` contains names and blank placeholders only. `.env*` remains
  ignored except the example file.
- Never expose `LUXIONEX_API_TOKEN`, `GITHUB_TOKEN`, or `OPENAI_API_KEY` in
  client bundles, URLs, browser storage, logs, or public source.

### HTTP request boundaries

- Agent API requires a configured `LUXIONEX_API_TOKEN` of at least 32
  characters and a matching Bearer authorization header.
- Agent API accepts JSON only and enforces a 16 KiB streamed body limit,
  including requests without a trustworthy Content-Length header.
- Trace API uses the same authentication boundary and enforces a 4 KiB
  streamed body limit.
- UTF-8 decoding is strict; malformed JSON, invalid encoding, unsupported
  content types, oversized requests, and unknown operations fail closed.
- API responses use `Cache-Control: no-store` and `Vary: Authorization`.

### Authorization and execution

- The Agent API decision engine permits only `github.repo`.
- GitHub issue creation and all other GitHub mutations are disabled in both
  the decision layer and GitHub service. They must not be re-enabled by merely
  adding an allowlist entry.
- The separate execution policy is default-deny for unknown connector/action
  pairs and validates OpenAI/Binance input shapes.
- Router parsing rejects operation identifiers with extra path segments.
- Runtime validates plan shape and size, evaluates every step before the first
  side effect, rejects the entire plan if any step is denied or unavailable,
  and reports connector failures as failures.
- Binance explicitly reports that its integration is not implemented; it
  cannot return a success-shaped placeholder for an unperformed operation.

### Privacy and retention

- Planner and TaskBus do not log raw prompts or task payloads.
- Logger redacts common credential fields and known token formats and caps
  retained entries at 500.
- Event history and telemetry retain bounded metadata rather than raw request
  or provider payloads.
- Trace API storage remains process-local and capped at 100 entries. It is
  not a durable audit ledger and must not be represented as one.
- MemoryStore uses a null-prototype snapshot object and validates keys/TTLs.

### Platform and CI

- `next.config.ts` sets security headers, disables the powered-by header,
  and enables React Strict Mode.
- The primary Vercel `luxionex` project has an active Firewall rule limiting
  requests under `/api/` to 20 requests per minute per client IP using a
  fixed window; excess requests are denied.
- GitHub Actions declares repository contents read-only, disables persisted
  checkout credentials, pins checkout/setup-node to commit SHAs, and runs
  lint, typecheck, tests, build, and npm audit.
- Dependabot is configured for npm and GitHub Actions updates.
- The lockfile currently resolves Next.js 16.5.2, ESLint 10.17.0,
  eslint-config-next 16.5.2, Vitest 5.1.2, and PostCSS 8.5.35.

## Verified external state

- The GitHub repository is public and the development branch was reported
  unprotected by the GitHub branch metadata endpoint. Required status checks
  and branch protection are therefore not established.
- The primary Vercel project currently has no configured environment
  variables in the inspected project environment list.
- The primary Vercel project has no verified successful production deployment
  for the current branch. Recent attempts were blocked by the account's
  deployment-rate limit; project metadata reported `live: false`.
- The API bearer token and GitHub token therefore still need to be configured
  through Vercel's encrypted environment settings before those API features
  can operate in a deployment.
- Snyk PR #12 reported 15 dependency findings against an older manifest/lock
  baseline. This branch's dependency versions are newer than the versions
  proposed by that PR, and a prior npm audit run reported zero vulnerabilities.
  A fresh Snyk scan against the final branch head has not been verified.

## Governance integration boundary

PRs #6, #7, and #8 contain separate governance enforcement, durable local
evidence storage, trusted identities, and signed-approval work. They are
stacked development branches and are not integrated into this application's
Agent API path.

Their own descriptions identify material limitations, including local
filesystem persistence, lack of distributed replay storage, static identity
enrollment, and absence of production key custody/KMS. The application
therefore keeps external mutations disabled. Do not describe the governance
prototype as an integrated, durable, production approval system.

## Remaining production blockers

1. **CI:** require a fully successful run on the exact final commit, including
   ESLint, TypeScript, all tests, production build, and npm audit.
2. **Vercel configuration:** configure `LUXIONEX_API_TOKEN`, `GITHUB_TOKEN`,
   `GITHUB_OWNER`, and `GITHUB_REPO` in the encrypted production environment.
   Keep `OPENAI_API_KEY` unset unless the internal OpenAI connector is needed.
3. **Deployment:** obtain a successful Vercel production deployment after the
   rate limit resets, then run HTTP smoke tests against the actual deployment.
4. **Branch governance:** enable branch protection and require the CI checks
   before merge. The connected GitHub toolset can inspect but cannot write
   repository rulesets/branch-protection settings.
5. **Dependency assurance:** obtain a fresh Snyk result or equivalent independent
   dependency scan for the exact final lockfile.
6. **Operational assurance:** define monitoring, secret rotation, backups,
   incident response, and an independent security review.
7. **Governance features:** keep all external write operations disabled until
   actor identity, signed approvals, one-time replay prevention, durable
   evidence, and post-execution evidence recording are integrated and tested
   against the actual deployment storage model.

## Release decision

**Not yet production-approved.** The code has stronger request, authorization,
privacy, and execution boundaries, but CI must pass on the final head, production
secrets and deployment are not configured/verified, branch protection is absent,
and the governance approval system is not integrated. The remaining blockers
are explicit and must not be hidden behind a successful local test or build.
