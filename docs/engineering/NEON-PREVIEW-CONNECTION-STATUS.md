# Neon Preview Connection — Engineering Status

**Status date:** 2026-12-17  
**Scope:** LUXIONEX review branch and isolated Neon validation branch only.  
**Production:** unchanged. No production database migration, credentials, or environment variables were modified.

## Verified

- Neon project: `SULAl Luxionex` (`dark-poetry-63701390`), PostgreSQL 17.
- Isolated validation branch: `luxionex-governance-validation` (`br-raspy-wave-advbgs1p`), parented from the existing production branch.
- Governance migration is applied to this isolated branch. The schema contains the five governance tables and the two SECURITY DEFINER functions.
- SQL behavior tests previously verified approval consumption, nonce replay rejection, evidence append, stale-head conflict rejection, and cleanup of test rows.
- The runtime privilege group `luxionex_app` is NOLOGIN. It has SELECT access and EXECUTE on the two governed stored functions; it does not receive direct INSERT/UPDATE/DELETE privileges on governance tables.
- A dedicated role `luxionex_preview` was created on the validation branch and granted membership in `luxionex_app`. It was explicitly returned to **NOLOGIN** while the runtime driver and secret are not yet wired.
- Live privilege inspection verified that `luxionex_preview` is not superuser, cannot create databases or roles, cannot replicate, cannot bypass RLS, has no CREATE privilege on schema public, can SELECT governance actors, cannot INSERT governance actors, cannot UPDATE approvals, and cannot INSERT evidence directly. It can execute the two governed stored functions.
- GitHub Actions CI for commit `163d89a446ee58d7c316429f243581f0d4371d34` completed successfully.
- Vercel deployment `dpl_F1JN4nZehk7h1c5RasoLiwwqmdEg` for that exact review-branch commit reached READY.

## Not yet verified / not connected

- `@neondatabase/serverless` is not yet a dependency in `package.json` or `package-lock.json`.
- `core/governance/NeonClient.ts` remains a driver-injected factory; no production runtime adapter is wired.
- The existing Agent API route does not instantiate or inject `GovernanceCoordinator`.
- No `DATABASE_URL` exists in the Vercel project environment. No database password or runtime connection string has been issued to Vercel.
- No request has yet executed from a Vercel Preview Function against Neon. A READY deployment and a successful SQL-tool query do not prove application connectivity.
- The Vercel deployment is still a review/Preview deployment; its successful build is not a database connectivity test.
- `MUTATION_EXECUTION_ENABLED` remains the immutable literal `false`.

## Required next sequence

1. Add and lock the official `@neondatabase/serverless` driver, then implement a server-only adapter with bounded query behavior and no client-side import.
2. Wire the coordinator only into the intended server-side governed execution path; keep ordinary read-only routes separate and keep all mutating actions disabled.
3. Add a narrowly scoped Preview-only database smoke test that returns no connection string, SQL data, or secret details. It must verify the authenticated database identity, expected database/schema, role membership, and read-only direct table privileges.
4. Only after the runtime code exists, set a strong password on `luxionex_preview`, enable LOGIN, and add an encrypted/sensitive `DATABASE_URL` to the exact Vercel Preview branch. Do not use the database owner credential.
5. Deploy the updated review branch and invoke the smoke test from the Vercel Preview runtime. Inspect the resulting response and runtime logs.
6. Verify a real read-only query and stored-function privilege checks from that Preview runtime. Do not attempt a mutation or connector side effect.
7. Keep Production untouched, PR #11 Draft/open, and `MUTATION_EXECUTION_ENABLED=false` until independent release gates are met.

## Decision

**Schema behavior and the isolated role privilege boundary have been tested. Application-to-Neon connectivity is NOT YET VERIFIED.** Do not describe LUXIONEX as database-connected, and do not configure Production.
