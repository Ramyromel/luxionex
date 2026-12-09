# LUXIONEX Decision, Policy, and Runtime Contract

- ID: LUX-SPEC-RUNTIME-001
- Version: 0.1
- Status: Draft — executable contract
- Parent: Architecture and Governance Model

## 1. Boundary

1. Decision Engine: input validation and proposal creation only.
2. Policy Engine: authorization decision only.
3. Agent Runtime: enforcement orchestration and executor invocation only after authorization.

No component may silently assume another component's responsibility.

## 2. Decision proposal contract

Required request fields: `actor`, `action`, and `resource` (non-empty strings). `payload` is optional JSON-serializable data. `requestId` is an optional correlation ID; one is generated when absent.

Output includes `decisionId`, `requestId`, `payloadDigest`, `valid`, `validationErrors`, and control IDs. The proposal is immutable at the top level.

## 3. Policy decision contract

The Policy Engine returns matching decision/request IDs, `policyVersion`, boolean `allowed`, status `allow | deny`, reason codes, control IDs, and evaluation timestamp.

A missing or invalid proposal is not authorization. Unknown actions MUST be denied. The default policy permits only `github.repository.read` and `github.issues.list`. Mutating actions are denied even if the caller supplies an `approval` property.

## 4. Runtime contract

For every request, the runtime MUST prepare a proposal, evaluate policy, append decision evidence, stop and append a blocked outcome if denied, invoke the executor only if authorization is explicitly true, append executed/failed outcome evidence, and return request-scoped evidence.

The executor receives a constrained context with action, resource, payload, actor label, request ID, and decision ID.

## 5. Evidence contract

Evidence MUST include evidence ID, sequence, timestamp, request/decision IDs, action, resource, payload digest, policy version, control IDs, outcome/reasons, previous hash, and record hash. Raw payloads, credentials, and full executor output MUST NOT be copied into evidence.

## 6. Acceptance criteria

- AC-RUNTIME-01: malformed requests are denied; executor calls = 0.
- AC-RUNTIME-02: unknown actions are denied; executor calls = 0.
- AC-RUNTIME-03: state-changing actions are denied by default; executor calls = 0.
- AC-RUNTIME-04: allowed actions invoke the executor exactly once.
- AC-RUNTIME-05: each processed request has decision and outcome records.
- AC-RUNTIME-06: executor exceptions produce failed outcome evidence.
- AC-RUNTIME-07: modifying a record or predecessor hash makes verification fail.
- AC-RUNTIME-08: evidence contains payload digest, not raw payload.
- AC-RUNTIME-09: invalid evidence integrity blocks execution; executor calls = 0.

## 7. Explicit non-guarantees

This contract does not establish authenticated identity, durable retention, distributed concurrency guarantees, production connector safety, or cryptographic signatures.
