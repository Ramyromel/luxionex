# LUXIONEX Runtime Evidence Standard

- ID: LUX-STD-EVID-001
- Version: 0.3
- Status: Draft — implementation baseline
- Authority: Enterprise Constitution → Governance Framework

## 1. Purpose

Define the minimum evidence required to demonstrate that a request was evaluated, allowed or denied, and either executed or blocked.

## 2. Required event sequence

A policy-allowed request MUST first pass signed-approval verification and atomic one-time consumption. The ledger records an `approval_consumed` event, followed by the decision event and an outcome event. The decision event MUST be persisted before executor invocation. If any required write or integrity check fails, execution MUST be blocked.

If execution completes but outcome persistence fails, the runtime MUST return an explicit evidence-persistence failure and MUST NOT report the operation as fully evidenced. A consumed approval remains consumed even when a later write fails.

## 3. Required metadata

Evidence MUST include evidence ID, sequence, timestamp, request ID, decision ID, verified actor identity ID, public-key fingerprint, approval ID, nonce digest, action, resource, payload digest, policy version, control IDs, outcome, previous hash, and record hash. Raw payloads, private keys, signatures, and raw approval nonces MUST NOT be persisted.

## 4. Integrity and durable local storage

Records are canonicalized and SHA-256 hashed. Each record references the previous record hash. Verification checks sequence continuity, predecessor links, and each record hash.

The local file adapter stores canonical JSON Lines, verifies the complete chain before appending, synchronizes each append, and uses an exclusive lock file to serialize cooperating local writers. The one-time approval consume operation performs replay-key lookup and append under the same lock. A malformed, truncated, or tampered ledger MUST fail closed; invalid records MUST NOT be silently skipped or auto-repaired.

A valid local hash chain does not prove resistance to an attacker with filesystem write access. Filesystem permissions and parent-directory trust are deployment prerequisites. Local locking does not provide cross-host/distributed coordination.

## 5. Identity and trust

Identity and signed approval requirements are defined in `LUX-STD-IDN-APR-001`. Caller-supplied actor labels are not trusted. Only a registry-configured active Ed25519 key with an explicit action scope can sign an approval accepted by the runtime.

## 6. Retention and deployment status

Remote immutable/WORM storage, external anchoring, durable administrative identity registry, authenticated enrollment, key custody/rotation, external timestamping, distributed replay protection, encryption-at-rest, formal retention/erasure policy, backup/recovery, and production deployment hardening are **not implemented**. The local file adapter and static identity registry are development/reference components, not a production audit or identity service.
