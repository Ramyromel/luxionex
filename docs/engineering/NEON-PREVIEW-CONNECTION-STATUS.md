# Neon Preview Connection — Engineering Status

**Status date:** 2026-12-19  
**Scope:** Preview-only diagnostic probe authentication and Neon connectivity evidence.  
**Production:** unchanged. No Production credentials, migrations, environment variables, or deployments were changed.

## Probe authentication decision

- The diagnostic route is enabled only when `VERCEL_ENV=preview` and `VERCEL_GIT_COMMIT_REF` exactly matches the branch-scoped `LUXIONEX_PROBE_BRANCH` variable. If the variable is unset or does not match, the route returns 404.
- The only accepted credential is the high-entropy `LUXIONEX_DB_PROBE_TOKEN` supplied as an HTTP Bearer token.
- Vercel's injected `x-vercel-oidc-token` header is not accepted. The custom `x-luxionex-oidc-token` header is not accepted either.
- OIDC verification is deliberately out of the probe's authorization path. It must not be re-enabled until a trusted component that obtains a Vercel-issued token and forwards it to the route has been implemented and tested end-to-end. A locally generated RSA test token is not evidence of that forwarding path.
- Configure `DATABASE_URL`, `LUXIONEX_DB_PROBE_TOKEN`, and `LUXIONEX_PROBE_BRANCH` only in the intended Vercel Preview branch scope. Do not configure these probe credentials in Production.
- The route authenticates before reporting whether the database URL is configured, reducing unauthenticated configuration disclosure.

## Verification status

- **VERIFIED (source change):** OIDC headers are not used as credentials by this route.
- **VERIFIED (source change):** The permitted branch is configured through `LUXIONEX_PROBE_BRANCH`, not hard-coded.
- **UNVERIFIED:** GitHub CI has not yet run against this change.
- **UNVERIFIED:** The intended Vercel Preview environment contains the three required variables.
- **UNVERIFIED:** A real authenticated request has reached Neon from the intended Preview deployment.
- **UNVERIFIED:** All eight database role/privilege checks pass against the intended Neon branch.
- A 200 response with `connected: true`, `verified: true`, and all checks true is required before describing Preview-to-Neon connectivity as verified.

## Release decision

Keep the probe Preview-only. Keep governed mutations disabled and Production untouched. Do not treat OIDC as an accepted authentication method until token acquisition, forwarding, signature validation, and project/environment binding have been demonstrated end-to-end.
