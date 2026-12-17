# Contributing

LUXIONEX is proprietary software. Access to this repository does not grant rights to reuse, redistribute, sublicense, or publish its contents.

## Engineering changes

- Keep changes narrowly scoped and describe the behavior they change.
- Do not claim production readiness from a successful build alone.
- Every security-sensitive behavior change must include a regression test.
- Do not enable external mutations unless identity, approval, durable evidence, and release controls are verified end-to-end.
- Never commit credentials, tokens, private keys, or production data.
- Do not log raw request payloads, prompts, or credentials.
- Treat CI, Preview deployment, live provider connectivity, and production release as separate verification stages.

## Bug report template

- **Component / endpoint:**
- **Commit SHA / branch:**
- **Environment:**
- **Steps to reproduce:**
- **Expected behavior:**
- **Actual behavior:**
- **Request (redacted):**
- **Response (redacted):**
- **Relevant logs (secrets removed):**
- **Impact and scope:**
- **Regression test or reproduction:**
