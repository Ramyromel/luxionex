# Runtime Integration Audit — 2026-12-16

## Purpose

This document records a source-level audit of the current default-branch execution path and the separate signed-approval governance prototype. It is an engineering map, not a security certification or proof that uninspected deployment middleware is absent.

## Baseline and scope

- Default-branch baseline reviewed: `d57e72465d5991bfb49ceabac23add205fd3d3d2`.
- Audit documentation branch: `chore/proprietary-governance-baseline`.
- Governance prototype reviewed: `feat/signed-identity-approvals`.
- Reviewed files include the agent and trace API routes, both DecisionEngine modules, ExecutiveAgent, Router, GitHub/Binance connector entry points, and the governance runtime, policy, identity approval, and ledger modules.
- No local test, typecheck, build, HTTP test, or dependency audit was executed as part of this source review.

## Findings

### F-01 — API decision singleton is unconditional allow

**Status: VERIFIED**

File: `core/engine/DecisionEngine.ts`

The file defines a class with a route allowlist and unknown-type denial, but the exported `decisionEngine` singleton is a separate object whose `decide()` returns `allowed: true` for every input and derives its route from caller-controlled `input.type`.

File: `app/api/agent/route.ts`

The API imports that singleton and uses it directly. Therefore, the class's route allowlist is not the control protecting this endpoint.

**Impact:** the API's decision gate is not fail-closed. This finding is about the inspected code path; it does not claim every route in the application has the same behavior.

### F-02 — API executive singleton returns an echo-shaped success

**Status: VERIFIED**

File: `core/agents/executive/index.ts`

The module exports an `ExecutiveAgent` class that dispatches through Router, but separately exports an `executiveAgent` object whose `execute()` returns `{ ok: true, route, payload }` without dispatching to Router.

File: `app/api/agent/route.ts`

The API imports and calls the object singleton, not an instance of the class.

**Impact:** a successful response from this API path is not evidence that a connector action occurred. The response can report `ok: true` while only echoing input data.

### F-03 — A second decision engine is not equivalent to the API decision engine

**Status: VERIFIED**

File: `core/decision/DecisionEngine.ts`

This engine evaluates a `{ connector, action, payload }` context, blocks a small set of action names, and otherwise returns allow. It is used by `core/router/index.ts`.

**Impact:** this is a separate routing control, not a substitute for the API's unconditional-allow singleton. Its final default-allow behavior also means it is not a complete default-deny policy.

### F-04 — Trace route accepts and returns process-local data

**Status: VERIFIED for the route handler; deployment-wide exposure remains OPEN**

File: `app/api/trace/route.ts`

POST parses caller-provided JSON and appends it to a module-level array. GET returns the array. The handler itself contains no authentication, authorization, schema validation, retention limit, or redaction.

**Open gap:** this review did not establish whether an upstream deployment layer protects this route. Do not conclude that the deployed endpoint is publicly reachable until deployment configuration and middleware are reviewed.

### F-05 — Signed-approval governance runtime is separate from the default API

**Status: VERIFIED**

The reviewed governance modules are on `feat/signed-identity-approvals`; the inspected default API route imports only the TypeScript `core/engine/DecisionEngine` and `core/agents/executive` modules. No integration from that API route to `src/governance/AgentRuntime` was found in the reviewed route source.

The prototype requires a valid policy allow, trusted identity, signed approval bound to decision/request/action/resource/payload digest/policy version, one-time approval consumption, and evidence persistence before executor invocation.

### F-06 — Governance runtime's default ledger is in-memory

**Status: VERIFIED**

File: `src/governance/agent-runtime.mjs`

The constructor defaults to `new EvidenceLedger()`, imported from `evidence-ledger.mjs`. The durable `FileEvidenceLedger` is a separate implementation and is not selected by that default constructor.

**Impact:** persistence across process restarts must not be inferred from using the default exported `agentRuntime`. A production integration must explicitly inject a durable adapter and validate its operational properties.

### F-07 — File ledger is not tamper-proof against a privileged filesystem attacker

**Status: VERIFIED as an explicit implementation limitation**

File: `src/governance/file-evidence-ledger.mjs`

The implementation documents that it is not WORM storage and cannot resist a privileged filesystem attacker. Its hash chain detects record-level modifications when checked against the current file, but the inspected design has no independent external trust anchor that prevents an attacker able to rewrite the complete file from rebuilding the chain.

Stale lock files fail closed and require operator investigation; automatic stale-lock recovery is not implemented.

## Execution contract required before integration

The integration must preserve this order:

1. Parse and validate a bounded request schema; reject malformed JSON and unknown fields where appropriate.
2. Authenticate the caller using a server-controlled identity source. Never treat a caller-supplied actor label as identity.
3. Normalize the request into an immutable proposal with stable request/decision identifiers and a canonical payload digest.
4. Evaluate a versioned default-deny policy against exact action and resource identifiers.
5. Verify any required signed approval against a trusted identity registry and exact proposal bindings.
6. Atomically consume the approval/replay token using a durable replay store.
7. Persist the decision evidence and verify ledger integrity before executor invocation.
8. Invoke only a narrowly scoped server-side executor; never accept executable connector names or privileged targets directly from untrusted input without an explicit mapping.
9. Persist the outcome. If execution succeeds but outcome persistence fails, return an explicit evidence-failure state rather than a normal success.
10. Return a response that distinguishes denied, not executed, executed, and executed-but-unrecorded outcomes.

## Integration blockers

- The existing API request shape and action vocabulary have not yet been mapped to the governance proposal contract.
- No server-side authentication contract has been established for the API routes.
- The governance runtime's default ledger is in-memory; durable storage and backup/recovery semantics are not yet selected.
- Trusted identity enrollment, key custody, rotation, revocation persistence, and deployment secrets management need a reviewed operational design.
- Existing connector behavior and all callers of the API/router have not yet been exhaustively enumerated.
- Trace access, retention, privacy, and authorization requirements remain open.
- Existing automated tests have not yet been inspected as a complete set or executed in this audit.

## Safe next implementation sequence

1. Inventory every route, caller, connector action, and test that depends on the current API/router contracts.
2. Define an explicit versioned request schema and server-side authentication boundary.
3. Add tests that prove malformed, unknown, unauthorized, mutating, unsigned, expired, replayed, and evidence-failure cases never reach an executor.
4. Integrate the governance runtime behind an explicit adapter using durable ledger and replay semantics; do not silently substitute the in-memory default.
5. Keep external write/mutation connectors disabled until authorization and signed-approval flows are proven end to end.
6. Re-run CI and record the exact tested commit SHA before considering merge.

## Conclusion

The current default API path is not protected by the governance controls described in the separate prototype. The prototype contains useful enforcement mechanisms, but its in-memory default ledger and operational identity limitations prevent treating it as production-ready. No runtime code was changed in this audit step; the next safe change requires a complete caller/action inventory and executable regression tests.


### F-08 — GitHub service is eagerly constructed and requires a token during module import

**Status: VERIFIED**

File: `core/services/github/GitHubServiceV2.ts`

The module constructs `githubServiceV2 = new GitHubServiceV2()` at module load. Its constructor throws when `GITHUB_TOKEN` is absent. The ExecutiveAgent module imports the GitHub connector for registration as a side effect, and that connector imports this service singleton.

**Impact:** importing the executive module can fail before a request is handled when the environment token is missing. This is a configuration/startup failure, not proof of unauthorized access. A later refactor should use lazy client initialization and explicit dependency injection, with tests for missing configuration.

### F-09 — Binance service reports success without performing an exchange operation

**Status: VERIFIED**

File: `core/services/binance/index.ts`

The current `execute()` logs the action and payload, then returns `success: true` with the same action and payload. No Binance SDK client or remote API call is present in this service implementation.

**Impact:** this is a mock/placeholder response and must not be interpreted as a completed Binance operation. The connector should remain explicitly disabled or be renamed as a mock until a real, reviewed implementation exists.

### F-10 — Existing Runtime tests do not cover the API singleton path

**Status: VERIFIED for the inspected test file; complete test-suite coverage remains OPEN**

File: `tests/core/runtime.test.ts`

The inspected tests exercise the Runtime class and inject a mock connector. The destructive-action test monkey-patches the planner and checks the Runtime reviewer path. It does not invoke `app/api/agent/route.ts`, nor does it assert that the API's imported decision/executive singletons reject unsafe requests.

**Impact:** the existing test evidence for Runtime behavior does not prove that the HTTP API path enforces the same controls. Add route-level tests with a spy executor and prove rejected input never reaches it.
