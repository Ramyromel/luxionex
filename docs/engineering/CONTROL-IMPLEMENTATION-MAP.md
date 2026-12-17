# Action and Governance Control Map

**Status:** Engineering traceability baseline; not an independent assurance statement.
**Source of action IDs:** `core/governance/ActionRegistry.ts`

| Control ID | Requirement | Enforcement point | Acceptance evidence | Status |
|---|---|---|---|---|
| LUX-CTRL-ACT-001 | Resolve only a registered connector/action pair. | `core/governance/ActionRegistry.ts:getActionDefinition` | `tests/core/governance-contract.test.ts` — unknown action denied. | Implemented; CI pending |
| LUX-CTRL-ACT-002 | Expose only explicitly API-approved registry entries. | `getApiActionDefinition`, `core/engine/DecisionEngine.ts` | `tests/core/governance-contract.test.ts` — API set is exactly `github.repo`. | Implemented; CI pending |
| LUX-CTRL-ACT-003 | Validate operation payloads centrally before execution. | `core/governance/PolicyEngine.ts:validatePayload` | `tests/core/governance-contract.test.ts` — invalid payloads rejected. | Implemented; CI pending |
| LUX-CTRL-ACT-004 | Keep disabled capabilities unavailable even when a connector exists. | `core/governance/PolicyEngine.ts` | `tests/core/governance-contract.test.ts` — Binance ticker denied. | Implemented; CI pending |
| LUX-CTRL-MUT-001 | Reject every mutating operation until the full governance path is integrated and independently verified. | `MutationGate.ts`; `PolicyEngine.ts`; `GovernanceCoordinator.ts`; `ConnectorManager.ts` | `tests/core/governance-contract.test.ts` and `tests/core/governance-execution.test.ts` — immutable switch, no approval consumption, no connector call, injected-coordinator bypass blocked. | Implemented; live storage integration pending |
| LUX-CTRL-EXE-001 | Bind execution to the exact connector instance reviewed before execution; recheck after asynchronous policy/authorization. | `core/manager/ConnectorManager.ts` | `tests/core/connector-manager.test.ts` and `tests/core/governance-execution.test.ts`. | Implemented |
| LUX-CTRL-RUN-001 | Reject dependency-bearing plans until DAG execution semantics exist. | `core/runtime/Runtime.ts:validStep` | `tests/core/runtime.test.ts` — dependency-bearing plan rejected before connector call. | Implemented |
| LUX-CTRL-IDN-001 | Bind execution to a cryptographically verified actor with scoped authority and a current key version. | `IdentityVerifier.ts`; `GovernanceCoordinator.ts`; SQL transaction rechecks actor status, scope, and key ID. | `tests/core/governance-execution.test.ts` — valid signature, revoked actor, payload mismatch, stale proof, invalid signature, and rotated key. | Implemented in code; live Neon enrollment/transaction pending |
| LUX-CTRL-APR-001 | Require a signed, expiring, action/resource/payload/policy/key-version-bound approval with atomic one-time consumption. | `ApprovalVerifier.ts`; `prepare_governed_execution` SQL function locks and consumes the approval in the same transaction as the intent evidence. | `tests/core/governance-execution.test.ts` — unavailable, context mismatch, expiry, wrong role, and key rotation; live database replay race remains unverified. | Implemented in code; live Neon transaction pending |
| LUX-CTRL-EVD-001 | Persist execution intent and outcome to a shared append-only hash chain; fail closed when evidence cannot be written or verified. | `NeonGovernanceStore.ts`; `001-governance-ledger.sql`; SQL head row locked during append; bounded `verifyEvidenceChain()`. | `tests/core/neon-governance-store.test.ts` — hash-chain verification, tampering, atomic SQL parameter contract, missing head. Live restart, concurrency, restore, and provider tamper tests remain open. | Adapter/migration implemented; Neon not provisioned or applied |

## Interpretation rules

- **Implemented; CI pending** means source and tests exist on the review branch; it does not mean the latest branch head has passed CI.
- **Open — not integrated** means a design, experimental branch, or test in another branch is not evidence of enforcement in the active application path.
- An action's `controlIds` are traceability references. They do not grant permission and cannot override the registry, policy, or mutation gate.
- No control in this document is independently audited or production-certified.
