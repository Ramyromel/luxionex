# Action and Governance Control Map

**Status:** Engineering traceability baseline; not an independent assurance statement.
**Source of action IDs:** `core/governance/ActionRegistry.ts`

| Control ID | Requirement | Enforcement point | Acceptance evidence | Status |
|---|---|---|---|---|
| LUX-CTRL-ACT-001 | Resolve only a registered connector/action pair. | `core/governance/ActionRegistry.ts:getActionDefinition` | `tests/core/governance-contract.test.ts` — unknown action denied. | Implemented; CI pending |
| LUX-CTRL-ACT-002 | Expose only explicitly API-approved registry entries. | `getApiActionDefinition`, `core/engine/DecisionEngine.ts` | `tests/core/governance-contract.test.ts` — API set is exactly `github.repo`. | Implemented; CI pending |
| LUX-CTRL-ACT-003 | Validate operation payloads centrally before execution. | `core/governance/PolicyEngine.ts:validatePayload` | `tests/core/governance-contract.test.ts` — invalid payloads rejected. | Implemented; CI pending |
| LUX-CTRL-ACT-004 | Keep disabled capabilities unavailable even when a connector exists. | `core/governance/PolicyEngine.ts` | `tests/core/governance-contract.test.ts` — Binance ticker denied. | Implemented; CI pending |
| LUX-CTRL-MUT-001 | Reject every mutating operation until the full governance path is integrated. | `core/governance/MutationGate.ts:MUTATION_EXECUTION_ENABLED`; `PolicyEngine` | `tests/core/governance-contract.test.ts` — mutation denied even when caller claims all gates passed. | Implemented; CI pending |
| LUX-CTRL-RUN-001 | Reject dependency-bearing plans until DAG execution semantics exist. | `core/runtime/Runtime.ts:validStep` | `tests/core/runtime.test.ts` — dependency-bearing plan rejected before connector call. | Implemented; CI pending |
| LUX-CTRL-IDN-001 | Bind execution to a cryptographically verified actor with scoped authority. | No production enforcement point yet. | Required future negative tests: unknown, revoked, suspended, wrong-scope identity. | Open — not integrated |
| LUX-CTRL-APR-001 | Require a signed, expiring, action/resource/payload/policy-bound approval with atomic one-time consumption. | No production enforcement point yet; experimental PR code is not wired into this path. | Required future negative tests: invalid signature, expired approval, replay, altered payload, wrong policy version. | Open — not integrated |
| LUX-CTRL-EVD-001 | Persist decision and execution evidence to a shared durable store and verify integrity. | Current process-local trace/event buffers are diagnostic only. | Required future tests: restart persistence, concurrent replay, tamper detection, storage outage fail-closed, recovery. | Open — not integrated |

## Interpretation rules

- **Implemented; CI pending** means source and tests exist on the review branch; it does not mean the latest branch head has passed CI.
- **Open — not integrated** means a design, experimental branch, or test in another branch is not evidence of enforcement in the active application path.
- An action's `controlIds` are traceability references. They do not grant permission and cannot override the registry, policy, or mutation gate.
- No control in this document is independently audited or production-certified.
