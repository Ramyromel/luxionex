# HTTP API Contract

## POST /api/agent

Requires `Authorization: Bearer <LUXIONEX_API_TOKEN>`.

Request content type: `application/json`.

Maximum request body: 16 KiB, enforced while streaming.

Current request schema:

```json
{ "type": "github.repo" }
```

Only `type` and optional `payload` keys are accepted. For `github.repo`, payload must be omitted or null. Only the explicitly API-exposed action `github.repo` is accepted.

Success: HTTP 200 with `{ decision, result }`.

Failure statuses:
- 503: server token is absent or shorter than 32 characters.
- 401: bearer token is absent or invalid.
- 400: malformed JSON, invalid request shape, unknown/non-API action, or policy denial.
- 413: body exceeds the configured limit.
- 415: content type is not JSON.
- 502: provider execution fails or returns a structured failure.

Responses are non-cacheable. Provider errors are not returned verbatim.

## POST /api/trace

Requires the same bearer token and JSON content type. Maximum body: 4 KiB.

Accepted metadata fields:
- `event`: required non-empty string, maximum 80 characters.
- `source`: optional string, maximum 80 characters.
- `correlationId`: optional string, maximum 128 characters.

Other fields are ignored and are never retained. Successful writes return HTTP 202.

## GET /api/trace

Requires the same bearer token. Returns the current process's bounded trace metadata buffer.

**Important:** trace storage is volatile, process-local, and not durable. It is not an audit ledger or evidence registry.
