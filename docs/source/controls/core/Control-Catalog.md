# LUXIONEX Control Catalog

- ID: LUX-CAT-CTRL-001
- Version: 0.3
- Status: Draft — measurable control baseline
- Authority: Enterprise Constitution → Governance Framework → Standards and Policies

## 1. Control status rules

- **Implemented:** executable enforcement point exists and mapped acceptance tests pass in CI.
- **Partial:** mechanism exists but one or more acceptance criteria are unmet.
- **Planned:** documented design only.
- **Blocked:** documented dependency prevents implementation.
- **Retired:** no longer applicable; retained for traceability.

A control MUST NOT be labelled implemented based only on prose or an unrelated test.

## 2. Control catalog

| Control ID | Domain | Objective / mandatory behavior | Enforcement point | Acceptance criterion | Verification | Status |
|---|---|---|---|---|---|---|
| LUX-CTRL-REQ-001 | Request | Validate action, resource, decision ID, and JSON payload; actor label is optional/untrusted | DecisionEngine | Missing required fields are denied; executor calls = 0 | Invalid-request test | Implemented |
| LUX-CTRL-DEC-001 | Decision | Create a decision context that can be bound by an external signer | DecisionEngine | Decision ID is UUIDv4 and immutable for approval binding | Decision-binding test | Implemented |
| LUX-CTRL-POL-001 | Policy | Deny actions not explicitly allowlisted | PolicyEngine | Unknown action denied; executor calls = 0 | Unknown-action test | Implemented |
| LUX-CTRL-POL-002 | Policy | Deny state-changing actions by default | PolicyEngine | Mutation denied even with caller-supplied approval flag | Mutation test | Implemented |
| LUX-CTRL-EXE-001 | Execution | Require matching policy authorization, verified identity, unused approval, and valid evidence before execution | AgentRuntime | Missing/mismatched/deny authorization never invokes executor | Denial, identity, replay, and binding tests | Implemented |
| LUX-CTRL-EVD-001 | Evidence | Record authorization decisions | EvidenceLedger | Decision record exists for allow and deny | Runtime evidence tests | Implemented |
| LUX-CTRL-EVD-002 | Evidence | Record blocked, executed, and failed outcomes | AgentRuntime | Outcome event follows each processed decision | Success/failure tests | Implemented |
| LUX-CTRL-EVD-003 | Evidence | Detect record alteration and broken hash links | EvidenceLedger | Tampered record fails verification | Tampering test | Implemented |
| LUX-CTRL-EVD-004 | Evidence | Preserve evidence across process restarts | FileEvidenceLedger | Reopened ledger verifies and returns prior records | Restart test | Implemented |
| LUX-CTRL-EVD-005 | Evidence | Serialize cooperating local writers | FileEvidenceLedger lock | Concurrent appenders produce one continuous verifiable sequence | Concurrency test | Implemented |
| LUX-CTRL-IDN-001 | Identity | Authenticate only through an out-of-band trusted Ed25519 public-key registry | TrustedIdentityRegistry | Unknown, inactive, revoked, or out-of-scope identities cannot execute | Identity and scope tests | Implemented |
| LUX-CTRL-IDN-002 | Identity | Derive executor actor from verified identity, not caller metadata | AgentRuntime | Executor context contains trusted identity ID and key fingerprint | Actor attribution test | Implemented |
| LUX-CTRL-APR-001 | Approval | Verify a decision-bound Ed25519 approval with strict schema, audience, expiry, and policy binding | verifySignedApproval | Altered, expired, or mismatched approvals are rejected | Signature/binding/expiry tests | Implemented |
| LUX-CTRL-APR-002 | Approval | Consume approval nonce and approval ID exactly once | EvidenceLedger.consumeOnce / FileEvidenceLedger.consumeOnce | Replays fail across concurrent local writers and process restarts | Replay and concurrency tests | Implemented |
| LUX-CTRL-DAT-001 | Data | Minimize evidence content | DecisionEngine / AgentRuntime | Raw payload, private key, raw signature, and nonce are absent from ledger | Payload-minimization test | Implemented |
| LUX-CTRL-OPS-001 | Operations | Separate implemented behavior from planned capabilities | README / implementation status | Production gaps are explicitly disclosed | Documentation status test | Implemented |

## 3. Machine-readable source

The executable registry is `src/governance/control-catalog.mjs`. The catalog and registry MUST be changed together. Each implemented control MUST remain mapped to at least one acceptance test in `tests/governance/`.

## 4. Scope limitations

The current runtime is a reference implementation using an in-memory or local-file evidence ledger, static trusted-key configuration, and injected executors. Authenticated administrative enrollment, durable identity lifecycle management, production key custody, key rotation, distributed replay protection, production adapters, and deployment controls remain open gaps. See [Implementation Status](../../../IMPLEMENTATION-STATUS.md).
