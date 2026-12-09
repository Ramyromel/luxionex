# LUXIONEX Decision, Policy, Identity, and Runtime Contract

- ID: LUX-SPEC-RUNTIME-001
- Version: 0.2
- Status: Draft — executable contract
- Parent: Architecture and Governance Model

## 1. Boundary

1. Decision Engine: input validation, decision ID assignment/validation, and proposal creation only.
2. Policy Engine: policy authorization decision only.
3. Trusted Identity and Approval: verify a signed intent from a registry-trusted identity.
4. Agent Runtime: consume approval once, enforce policy and evidence gates, and invoke the executor only after every gate passes.

No component may silently assume another component's responsibility.

## 2. Decision proposal contract

Required request fields: `action` and `resource` (non-empty strings). `actor` is optional untrusted caller metadata and is never authentication. `payload` is optional JSON-serializable data. `requestId` is an optional correlation ID; `decisionId` is optional but, when supplied, must be a UUIDv4 so an external signer can approve that exact proposal. IDs are generated when absent.

Output includes `decisionId`, `requestId`, `payloadDigest`, `valid`, `validationErrors`, and control IDs. The proposal is immutable at the top level.

## 3. Policy decision contract

The Policy Engine returns matching decision/request IDs, `policyVersion`, boolean `allowed`, status `allow | deny`, reason codes, control IDs, and evaluation timestamp.

A missing or invalid proposal is not authorization. Unknown actions MUST be denied. The default policy permits only `github.repository.read` and `github.issues.list`. Mutating actions are denied even if the caller supplies an approval property.

## 4. Trusted identity and signed approval contract

Every policy-allowed request MUST include an Ed25519 signed approval from an active identity in the trusted registry. The registry is provisioned out of band and maps identity ID to public key, SHA-256 key fingerprint, status, and explicit action scopes. The default registry is empty.

The approval signature covers a strict canonical payload containing fixed audience/version, identity ID, approval ID, 256-bit nonce, decision ID, request ID, action, resource, payload digest, policy version, issued-at, and expiry. Maximum approval lifetime is five minutes; allowed clock skew is 30 seconds.

The runtime MUST reject missing, invalid, expired, mismatched, untrusted, revoked, suspended, or out-of-scope approvals. It MUST atomically consume the nonce before appending the allow decision and before executor invocation. A replay guard failure MUST fail closed. The same approval cannot be reused after process restart when the durable local ledger is used.

The executor actor MUST be derived from the verified identity, not from caller-supplied actor metadata. Private keys MUST remain outside the repository and runtime.

## 5. Runtime contract

For every request, the runtime MUST prepare a proposal, evaluate policy, verify identity and approval for a policy allow, atomically consume the approval, persist the decision event, verify evidence integrity, invoke the executor only if all checks pass, persist an executed/failed outcome, and return request-scoped evidence.

The executor receives a constrained context containing action, resource, payload, verified actor identity, public-key fingerprint, approval ID, request ID, and decision ID.

## 6. Evidence contract

Evidence MUST include approval-consumption, decision, and outcome events as applicable. Evidence includes identity ID, key fingerprint, approval ID, nonce digest, request/decision IDs, action, resource, payload digest, policy version, control IDs, outcome/reasons, previous hash, and record hash. Raw payloads, private keys, raw signatures, and raw nonces MUST NOT be persisted.

## 7. Acceptance criteria

- AC-RUNTIME-01: malformed requests are denied; executor calls = 0.
- AC-RUNTIME-02: unknown actions are denied; executor calls = 0.
- AC-RUNTIME-03: state-changing actions are denied by default; executor calls = 0.
- AC-RUNTIME-04: missing or invalid identity approval is denied; executor calls = 0.
- AC-RUNTIME-05: a valid approval executes at most once.
- AC-RUNTIME-06: changed decision/request/action/resource/payload/policy binding is denied.
- AC-RUNTIME-07: expired, revoked, suspended, or out-of-scope identity approvals are denied.
- AC-RUNTIME-08: concurrent/restarted replay attempts result in one successful consumption only.
- AC-RUNTIME-09: evidence integrity failure blocks execution; executor calls = 0.
- AC-RUNTIME-10: execution and failure outcomes are recorded without raw secret material.

## 8. Explicit non-guarantees

This contract does not establish authenticated administrative enrollment, production key custody, key rotation, distributed replay protection, WORM retention, production connector safety, or production readiness.
