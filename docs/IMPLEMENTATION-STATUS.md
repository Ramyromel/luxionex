# LUXIONEX Implementation Status

- Status date: 2026-12-09
- Release status: experimental governance enforcement prototype
- Production readiness: **not established**

A feature is marked implemented only when executable code and a relevant automated test exist.

## Implemented in the feature branch

| Capability | Evidence | Status |
|---|---|---|
| Request validation and normalized decision proposal | `src/governance/decision-engine.mjs` | Implemented |
| Caller-supplied decision ID validation for signed binding | Decision Engine | Implemented |
| Explicit default-deny action policy | `src/governance/policy-engine.mjs` | Implemented |
| Mandatory policy and identity approval gate | `src/governance/agent-runtime.mjs` | Implemented |
| Trusted Ed25519 public-key registry | `TrustedIdentityRegistry` | Implemented |
| Explicit per-identity action scopes | `TrustedIdentityRegistry.resolve` | Implemented |
| In-process identity suspension and revocation | `TrustedIdentityRegistry.suspend / revoke` | Implemented |
| Exact decision-bound Ed25519 approval verification | `verifySignedApproval` | Implemented |
| Maximum five-minute approval lifetime and audience check | Signed approval verifier | Implemented |
| Atomic one-time nonce consumption in memory | `EvidenceLedger.consumeOnce` | Implemented |
| Atomic one-time nonce consumption in local durable ledger | `FileEvidenceLedger.consumeOnce` | Implemented |
| Durable local JSONL evidence ledger | `src/governance/file-evidence-ledger.mjs` | Implemented |
| Verified actor attribution | Runtime derives actor from registered key, not request actor | Implemented |
| Evidence records approval and key fingerprint without raw nonce/signature | Runtime and ledger tests | Implemented |
| Replay, tampering, expiry, scope, and concurrency tests | `tests/governance/` | Automated tests added; CI pending |

## Planned / not implemented

- Authenticated administrative identity enrollment and durable registry management.
- Key custody service, HSM/KMS integration, secure key generation/storage guidance, and rotation protocol.
- Multi-party/quorum approval and separation-of-duties workflow.
- External trusted timestamping and non-repudiation service.
- Distributed replay protection across hosts, network filesystems, or multiple regions.
- Remote immutable/WORM evidence storage or external anchoring.
- Encryption-at-rest, formal retention/erasure, backup, and disaster recovery policies.
- Production GitHub, Binance, OpenAI, or other external adapters.
- Production deployment, secrets management, monitoring, alerting, and incident response.
- Formal independent security assessment and compliance certification.

## Important interpretation

Every policy-allowed request now requires a valid Ed25519 approval from a trusted registry identity. The default runtime has an empty identity registry and therefore fails closed until a deployment explicitly provisions trusted public keys and action scopes. The request's `actor` string is not authenticated and is never forwarded as the executor identity.

The private signing key is held by the external signer. The repository contains an offline signing helper for tests/integration, not a production key-management service. Identity enrollment is currently static configuration; suspension/revocation is in-process and is not distributed or durable across restarts unless the deployment reloads trusted configuration.

The local file ledger serializes cooperating local writers and persists one-time approval consumption across process restarts. It is not WORM storage and cannot resist an actor with filesystem write access. Its lock does not coordinate hosts or network filesystems. A consumed approval remains consumed if a later decision/outcome write fails; operators must reconcile and request a new approval rather than replaying the same envelope.

The default policy remains intentionally restrictive: only `github.repository.read` and `github.issues.list` are allowlisted by default. These are policy examples; the repository does not provide production GitHub adapters. A policy allow does not prove a connector exists or that an external operation was completed.

Production readiness remains **not established**. These are reference implementation components, not a production identity provider, key custody system, distributed authorization service, or immutable audit service.

## Verification state

A fresh CI run is required for the signed-identity branch. The prior successful CI runs do not verify these changes. Passing CI will establish only the tested repository behavior, not production readiness.
