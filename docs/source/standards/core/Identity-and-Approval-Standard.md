# LUXIONEX Identity and Signed Approval Standard

- ID: LUX-STD-IDN-APR-001
- Version: 1.0
- Status: Draft — implementation baseline
- Authority: Enterprise Constitution → Governance Framework

## 1. Purpose and security boundary

This standard defines how the runtime attributes an actor to a trusted cryptographic identity and verifies one-time approval of an exact decision. A caller-supplied actor string, username, email, or boolean approval flag is never proof of identity or consent.

The runtime accepts only Ed25519 public keys provisioned through a trusted registry outside the request path. There is no self-registration endpoint. A private signing key MUST remain outside the runtime and repository.

## 2. Trusted identity registry

Each registry entry MUST contain:
- a unique immutable `identityId`;
- an Ed25519 public key;
- an active, suspended, or revoked status;
- an explicit non-empty list of permitted action identifiers;
- a SHA-256 fingerprint derived from the DER SubjectPublicKeyInfo representation.

The runtime MUST reject unknown, suspended, revoked, or out-of-scope identities. Wildcard action scopes are not supported by the current implementation. Revocation and suspension MUST take effect before subsequent approvals are verified. Identity enrollment and key replacement are trusted administrative operations, not request-supplied operations.

## 3. Signed approval envelope

Every policy-allowed operation MUST carry an Ed25519 signed approval. The signed canonical payload includes:
- schema version and fixed audience `luxionex-agent-runtime`;
- identity ID, unique approval ID, and a 256-bit random nonce;
- exact decision ID and request ID;
- action and resource;
- SHA-256 payload digest;
- exact policy version;
- issued-at and expiry timestamps.

The signature covers the complete canonical payload. The verifier MUST reject unknown/missing payload fields, invalid signatures, mismatched bindings, invalid audience/version, invalid timestamps, and approvals older than the maximum five-minute lifetime. The accepted clock skew is limited to 30 seconds.

## 4. One-time consumption and replay defense

After cryptographic verification and before recording an allow decision or invoking an executor, the runtime MUST atomically consume the approval nonce. The replay key is a SHA-256 digest of the identity ID and nonce; raw nonces and signatures MUST NOT be written to evidence.

The ledger MUST serialize the check-and-append operation. A duplicate nonce MUST be denied. If the replay guard is unavailable, corrupt, or cannot persist consumption, execution MUST fail closed. A consumed approval remains consumed even if a later decision-record write fails; a new approval is required.

The local file ledger implements this with its exclusive local lock and durable append. This is limited to cooperating processes on one trusted local filesystem; it is not a distributed replay store.

## 5. Execution and evidence

The executor actor MUST be derived from the verified identity record, never from the caller's actor field. The evidence record MUST include identity ID, public-key fingerprint, approval ID, nonce digest, decision ID, request ID, action, resource, payload digest, policy version, and outcome. It MUST NOT contain the private key, raw signature, raw nonce, or raw request payload.

A policy allow without a valid trusted identity and an unused signed approval MUST NOT invoke the executor. A signature is approval of the exact proposal and does not override policy restrictions.

## 6. Operational limitations

Implemented prototype capabilities include Ed25519 verification, static trusted-key registry, explicit action scopes, suspension/revocation in the in-process registry, five-minute maximum approval lifetime, exact decision/request/payload/policy binding, and atomic one-time consumption in the local evidence ledger.

Not implemented: authenticated administrative enrollment, durable identity registry/revocation distribution, hardware-backed key custody or KMS integration, key rotation protocol, multi-party/quorum approvals, external trusted timestamps, distributed replay protection, remote immutable evidence storage, and production deployment hardening. Production readiness is not established.
