# Neon Preview Connection — Engineering Status

**Status date:** 2026-12-17  
**Baseline PR:** [#11](https://github.com/Ramyromel/luxionex/pull/11)  
**Remediation branch:** `fix/governance-ledger-hardening`  
**Verified remediation commit:** `9441e70d3ce194acbcf1527568c7af9b33a52a29`  
**Remediation scope:** application code, additive SQL migration, and CI integration tests.  
**Production:** unchanged. No production credentials, migrations, or environment variables were changed.

## Verified baseline

The prior Preview deployment `dpl_BnWuuVG2BJpdgtqUSsdxmqyYK4Fv` was reported READY for commit `47bf2e99789c6ba4695e629bf095fb585232f661`. The Preview probe returned 401 without credentials, confirming that the route's authentication guard was reached. That response does **not** verify a database connection.

The branch-scoped encrypted Preview variables `DATABASE_URL` and `LUXIONEX_DB_PROBE_TOKEN` were previously confirmed present without decrypting their values. Their presence and a 401 response are not proof that the Neon connection succeeds.

## Implemented and CI-verified in remediation branch

- A shared `MIN_BEARER_TOKEN_LENGTH` constant now governs Agent, Trace, and Preview probe authentication.
- Evidence hashes are versioned. Existing version-1 rows retain their original verification algorithm; new version-2 rows hash both the event and all denormalized metadata fields (event type, request ID, actor ID, action ID, resource, and payload digest). This avoids invalidating a pre-existing ledger during migration.
- Evidence verification reads those columns and reconstructs the same canonical hash input.
- An additive migration `002-governance-evidence-integrity.sql` rejects event/column metadata disagreement at the database boundary.
- Evidence-head conflicts receive at most three bounded retries. Exhaustion during outcome recording returns the explicit `EVIDENCE_OUTCOME_INDETERMINATE` error; non-conflict database failures are not retried.
- Nonce rows are retained by default. A privileged, non-PUBLIC maintenance function supports pruning only beyond a conservative 24-hour window; the application role receives no execute permission. No scheduled maintenance job has been configured yet.
- CI run [50073051970](https://github.com/Ramyromel/luxionex/actions/runs/50073051970) completed successfully for commit `9441e70d3ce194acbcf1527568c7af9b33a52a29`: npm ci, ESLint, TypeScript, Vitest, PostgreSQL 17 migrations and integration tests (including 20 concurrent consumers), Next.js build, and npm audit all passed.
- A baseline Content-Security-Policy is applied alongside the existing security headers.

## Verified remediation state

- **VERIFIED:** GitHub Actions run `50073747588` passed all substantive CI steps on code/workflow commit `e0ab8b71837a558c13d3846a87fd8a42363a8952`: npm ci, lint, typecheck, unit tests, PostgreSQL 17 migration/integration/concurrency suite, build, and npm audit.
- **VERIFIED:** GitHub Actions run `50074073234` also passed on documentation follow-up commit `4ba0e94e05a8a3935507f142dee2551fb10cc6ec`.
- **VERIFIED:** Vercel Preview deployment `dpl_99U8QnFVbpJbdUNfDw9rbopy68im` reached `READY` for exact commit `e0ab8b71837a558c13d3846a87fd8a42363a8952` at `https://luxionex-jgfgfltpu-sulai-luxionex.vercel.app`. This proves the Preview build only; it does not prove Neon connectivity.
- **VERIFIED:** Migration 002 was applied only to isolated Neon validation branch `luxionex-governance-validation` (`br-raspy-wave-advbgs1p`). Catalog checks confirmed `hash_version`, the consistency trigger, nonce index, and that neither `luxionex_preview_login` nor PUBLIC can execute the nonce-pruning function. The validation branch still has zero evidence rows; the trigger behavior was exercised in a rolled-back test. Production was not touched.
- Migration 002 has **not** been applied to the Neon validation branch. It must be reviewed and tested in CI first, then applied only to the isolated validation branch with a privileged migration role.
- Vercel Preview → Neon live connectivity remains **UNVERIFIED**. The protected probe has not been invoked; it must return `connected: true`, `verified: true`, and all eight checks passing from the READY remediation deployment. No secret was retrieved or exposed.
- No governed mutation is integrated into the Agent API. `MUTATION_EXECUTION_ENABLED` remains the immutable literal `false`.
- No external connector mutation, production migration, or production deployment was performed.

## Snyk and external check status

The repository workflow directory contains only `.github/workflows/ci.yml`; there is no Snyk workflow or Snyk action to remove from source. The Snyk failure observed on PR #11 is an external GitHub integration/check, reportedly caused by the private-test quota. Removing that check requires changing or disconnecting the Snyk GitHub App/integration or its repository check configuration in GitHub/Snyk administration. No such administrative mutation was made from this code branch. The active repository CI retains `npm audit --audit-level=low`.

## Release decision

Keep PR #11 open and unmerged. Keep mutations disabled and Production untouched. Do not describe Neon as connected until the protected Preview probe passes against the exact remediation deployment.
