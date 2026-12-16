# API Access and Execution Boundary

## Current contract

The `POST /api/agent` and `GET|POST /api/trace` handlers require a server-configured bearer token:

- Environment variable: `LUXIONEX_API_TOKEN`.
- Minimum configured and presented token length: 32 characters.
- Missing or shorter configuration fails closed.
- Comparison uses SHA-256 digests and `timingSafeEqual`.
- This is a shared-secret boundary, not an individual authenticated actor identity system. Token entropy, rotation, secret storage, rate limiting, and deployment-level access controls remain operational requirements.

## Request body limits

Both routes use the shared incremental reader in `core/api/readBoundedBody.ts`.

- Maximum accepted body: 64 KiB.
- `Content-Length` is an early-rejection hint only.
- The actual streamed byte count is authoritative.
- Reading is cancelled when the next chunk would exceed the limit.
- UTF-8 decoding is fatal; malformed byte sequences are rejected.
- JSON parsing occurs only after bounded reading succeeds.

## Agent route behavior

The Decision Engine is default-deny. Only `github.repo` is currently allowlisted as a route identifier. Mutating actions, including `github.createIssue`, and unknown route identifiers are rejected.

An allow decision does not imply that an operation is executed. The API executor and the exported `ExecutiveAgent` are deliberately disabled and return `executed: false`; the API responds with HTTP 501. A future executor response is not treated as success unless it explicitly returns `executed: true`; unconfirmed responses return HTTP 502. No external connector is reachable through these execution entry points.

Do not enable a real executor until the request contract, authenticated identity, signed approval/replay controls, durable evidence requirements, and exact connector action mapping have been integrated and tested end to end.

## Trace route limitations

Trace reads and writes require the same shared bearer token. The in-process buffer is capped at 500 records and is not durable, distributed, tamper-evident, or a trusted evidence ledger. It has no per-user authorization or retention/redaction policy. Do not submit secrets, credentials, private keys, or sensitive personal data.

## Verification status

Automated tests are included for authentication, bounded reads, malformed requests, decision denial, and the disabled executor. A passing test result must be established by CI for the exact commit SHA; this document does not claim tests have run merely because test files exist.
