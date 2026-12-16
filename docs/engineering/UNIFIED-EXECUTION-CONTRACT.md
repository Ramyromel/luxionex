# LUXIONEX Unified Execution Contract

**Status:** Phase 1 implemented on the review branch; end-to-end mutation authorization is NOT IMPLEMENTED.
**Scope:** TypeScript application execution path.
**Normative rule:** Unknown, disabled, malformed, or incompletely authorized actions fail closed.

## Required sequence

`Action Registry → Decision → Policy → Identity → Approval → Execution → Evidence`

The stages are not interchangeable. A later stage cannot repair a failed earlier stage, and no caller-supplied label is proof that a stage succeeded.

| Stage | Contract | Current implementation | Status |
|---|---|---|---|
| Action Registry | One canonical capability record per operation: stable ID, connector/action, enabled state, API exposure, execution mode, required controls. | `core/governance/ActionRegistry.ts` | Implemented; control catalog reconciliation remains open |
| Decision | Resolve the requested operation only through the registry; API exposure is a strict subset. | `core/engine/DecisionEngine.ts` | Implemented |
| Policy | Validate action state and payload; reject unregistered and disabled operations. | `core/governance/PolicyEngine.ts`, `core/decision/DecisionEngine.ts` | Implemented |
| Identity | Establish a cryptographically verified actor and its scope. | Existing HTTP bearer token is machine authentication only; it is not an individual trusted identity. | Open |
| Approval | Verify a signed, action/resource/payload/policy-bound approval and consume it once. | Experimental prototype is not integrated into this execution path. | Open |
| Execution | Invoke only the exact connector/action that passed the preceding gates. | `core/manager/ConnectorManager.ts`; Router and Runtime use this boundary. | Partial; read-only only |
| Evidence | Persist decision, identity, approval, execution result, and integrity metadata to shared durable storage. | Current trace/event history is process-local diagnostics, not an audit ledger. | Open |

## Hard mutation boundary

- `MUTATION_EXECUTION_ENABLED` is an immutable `false` release constant.
- The mutation gate rejects mutating actions before connector invocation.
- No mutating capability is currently enabled in the canonical registry.
- Adding a new action to the registry does not by itself authorize it. A mutating action remains blocked until the production identity, approval, and durable-evidence adapters are integrated and verified.
- No external write, delete, transfer, publication, or other state-changing connector operation may be enabled by an API allowlist change alone.

## API exposure

The API action set is derived from `apiExposed` entries in the canonical registry. It must remain a strict subset of the internal registry. The current API exposure is only `github.repo`. The API bearer token remains machine-to-machine authentication; it does not establish an individually attributable human/service identity or approval authority.

## Runtime plan constraints

The current Runtime executes plans sequentially. The `dependsOn` field exists in the planner type but dependency/DAG semantics are not implemented. Runtime therefore rejects any plan step containing `dependsOn`; it must not silently ignore dependency declarations.

## Verification requirements before mutation activation

1. Authenticated identity enrollment, key custody, rotation, revocation, and recovery are implemented for the deployment environment.
2. Approval signatures bind the exact action ID, resource, payload digest, decision/request IDs, policy version, expiry, and unique nonce.
3. Approval consumption is atomic and replay-resistant across concurrent instances and restarts.
4. A shared durable evidence backend is selected, with integrity verification, access control, retention, backup, and recovery tests.
5. Connector execution rechecks the same immutable action definition and authorization context immediately before invocation.
6. Tests prove deny-before-execution for missing identity, wrong scope, missing/expired/replayed approval, policy drift, evidence unavailability, connector replacement, and execution failure.
7. CI and independent review pass on the exact commit. Only then may a separately reviewed release change the immutable mutation switch.

## Non-claims

This contract does not claim production identity, signed approvals, durable evidence, distributed replay protection, independent audit, or production readiness. The experimental PRs #6–#8 are not treated as integrated merely because their code exists elsewhere in the repository.
