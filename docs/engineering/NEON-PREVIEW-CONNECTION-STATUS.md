# Neon Preview Connection — Engineering Status

**Status date:** 2026-12-17  
**Code branch:** `fix/governance-portal-conflicts`  
**Verified code commit:** `d6ed766b300d5ea7a0b2823abbdc46efce674c23`  
**Scope:** Review branch and isolated Neon validation branch only.  
**Production:** unchanged. No Production credentials, migrations, or environment variables were changed.

## Verified — GitHub CI

GitHub Actions run [49940803924](https://github.com/Ramyromel/luxionex/actions/runs/49940803924) completed with conclusion **success** for commit `d6ed766b300d5ea7a0b2823abbdc46efce674c23`.

- Dependency installation: passed.
- ESLint: passed.
- TypeScript type-check: passed.
- Vitest: **21 test files passed**.
- Next.js production build: passed (`Compiled successfully`).
- `npm audit --audit-level=low`: **0 vulnerabilities**.

Non-blocking toolchain warnings observed in the job logs:
- Node.js `punycode` deprecation warning.
- GitHub Actions warning that the pinned checkout/setup-node actions still target Node.js 20 and are being forced to Node.js 24 by the runner.
These warnings did not fail this run and are not evidence of a Neon connectivity problem.

## Verified — Neon isolated validation branch

- Neon project: `SULAl Luxionex` (`dark-poetry-63701390`), PostgreSQL 17.
- Validation branch: `luxionex-governance-validation` (`br-raspy-wave-advbgs1p`), parent `br-weathered-bar-ad0rs8zo`; branch state reported **ready**.
- The five governance tables and two governed stored functions are present.
- Runtime login role: `luxionex_preview_login`.
- Runtime role is LOGIN but not superuser, CREATEDB, CREATEROLE, replication, or BYPASSRLS.
- `luxionex_preview_login` is a member of `luxionex_app`; both `luxionex_app` and the legacy `luxionex_preview` role remain NOLOGIN.
- The runtime role has SELECT on all five governance tables and has **no INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, or TRIGGER privilege** on any of those tables.
- The runtime role has no CREATE privilege on schema `public`.
- Both stored functions are SECURITY DEFINER, owned by `neondb_owner`, and set `search_path=pg_catalog, public, pg_temp`.
- The runtime role can EXECUTE both governed functions; PUBLIC cannot EXECUTE either function.
- Read-only inspection found zero actor, approval, nonce, and evidence rows, and one evidence-head row. No SQL mutation was performed during this verification.

The function signatures were inspected from PostgreSQL catalogs. The application adapter supplies 10 bound arguments to `append_governance_evidence` and 14 to `prepare_governed_execution`, matching the catalog identities.

## Verified — code and environment configuration

- `@neondatabase/serverless@1.2.2` is present in `package.json` and the lockfile; CI accepted the locked dependency through `npm ci`.
- `core/governance/NeonClient.ts` is server-only and constructs the Neon SQL adapter from `DATABASE_URL`, with query-text and parameter-count bounds.
- `app/api/internal/neon-preview-check/route.ts` is a server-side, bearer-protected, no-store Preview probe restricted to `VERCEL_ENV=preview` and the exact review branch.
- Encrypted/sensitive `DATABASE_URL` and `LUXIONEX_DB_PROBE_TOKEN` variables were added only to the Preview target for `fix/governance-portal-conflicts`. Secret values are intentionally not recorded here.
- The probe checks the expected database, runtime role, schema, role membership, no public schema CREATE, read access, no direct writes, and EXECUTE privileges for both governed functions.

## Not yet verified / release gaps

- **Vercel runtime-to-Neon connectivity is NOT VERIFIED.** The Vercel API rejected the attempted new Preview deployment with HTTP 402 because the Free plan daily API deployment limit had been reached. The existing READY deployment is older and does not contain commit `d6ed766`; it cannot prove this code's connectivity.
- No successful request has yet run `/api/internal/neon-preview-check` from a Vercel Preview deployment containing the current commit.
- The Neon adapter unit tests use a mocked SQL client. They validate adapter behavior/contracts, not a live Vercel-to-Neon network path.
- The Preview probe route currently has no dedicated route-level test file; its auth, branch guard, response and failure behavior remain a test-coverage gap.
- The existing Agent API route does not instantiate `GovernanceCoordinator` or the Neon store. The database adapter and probe do not constitute end-to-end governed execution integration.
- `MUTATION_EXECUTION_ENABLED` remains the immutable literal `false`; no mutation execution was enabled or attempted.

## Next verification sequence

1. After the Vercel daily deployment allowance resets, deploy the exact review branch at the current commit using the branch-scoped Preview environment.
2. Invoke `/api/internal/neon-preview-check` with the stored bearer token without exposing it in logs or chat.
3. Verify the response reports `connected: true`, `verified: true`, and all eight checks passing; inspect runtime logs for secret leakage.
4. Add focused route-level tests for the Preview probe before treating its behavior as fully regression-covered.
5. Keep Production untouched, PR #11 Draft/open, and `MUTATION_EXECUTION_ENABLED=false` until the separate integration and release gates are met.

## Decision

**VERIFIED:** GitHub CI, isolated Neon branch readiness, runtime-role privilege boundary, stored-function security metadata, and the code/configuration prerequisites.

**NOT VERIFIED:** Vercel Preview runtime connectivity to Neon and end-to-end governed execution.

Do not describe the application as connected to Neon until the current Preview deployment successfully executes the protected probe. Do not configure Production or enable mutating execution as part of this verification.
