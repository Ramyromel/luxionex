import { createPublicKey, verify as verifySignature } from "node:crypto";
import { canonicalJson } from "@/core/governance/Canonical";
import type {
  GovernanceRequest,
  GovernanceStore,
  IdentityProof,
  VerifiedIdentity,
} from "@/core/governance/GovernanceTypes";

const MAX_PROOF_AGE_MS = 60_000;
const MAX_CLOCK_SKEW_MS = 30_000;

export class IdentityVerifier {
  constructor(private readonly store: GovernanceStore) {}

  async verify(
    proof: IdentityProof,
    request: GovernanceRequest,
    payloadDigest: string,
    now = Date.now()
  ): Promise<VerifiedIdentity> {
    if (
      !proof ||
      typeof proof.actorId !== "string" ||
      typeof proof.keyId !== "string" ||
      typeof proof.signature !== "string" ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(proof.nonce) ||
      !Number.isSafeInteger(proof.issuedAt)
    ) {
      throw new Error("IDENTITY_PROOF_INVALID");
    }

    if (
      proof.requestId !== request.requestId ||
      proof.actionId !== request.actionId ||
      proof.resource !== request.resource ||
      proof.payloadDigest !== payloadDigest
    ) {
      throw new Error("IDENTITY_CONTEXT_MISMATCH");
    }

    if (
      proof.issuedAt > now + MAX_CLOCK_SKEW_MS ||
      now - proof.issuedAt > MAX_PROOF_AGE_MS
    ) {
      throw new Error("IDENTITY_PROOF_EXPIRED");
    }

    const actor = await this.store.getActor(proof.actorId);
    if (!actor || actor.status !== "active") {
      throw new Error("IDENTITY_NOT_ACTIVE");
    }
    if (actor.keyId !== proof.keyId) {
      throw new Error("IDENTITY_KEY_MISMATCH");
    }
    if (!actor.scopes.includes(request.actionId)) {
      throw new Error("IDENTITY_SCOPE_DENIED");
    }

    let valid = false;
    try {
      const publicKey = createPublicKey(actor.publicKeyPem);
      const signed = canonicalJson({
        actorId: proof.actorId,
        keyId: proof.keyId,
        requestId: proof.requestId,
        actionId: proof.actionId,
        resource: proof.resource,
        payloadDigest: proof.payloadDigest,
        issuedAt: proof.issuedAt,
        nonce: proof.nonce,
      });
      const signature = Buffer.from(proof.signature, "base64");
      valid = signature.length === 64 &&
        signature.toString("base64") === proof.signature &&
        verifySignature(
          null,
          Buffer.from(signed, "utf8"),
          publicKey,
          signature
        );
    } catch {
      valid = false;
    }

    if (!valid) throw new Error("IDENTITY_SIGNATURE_INVALID");
    return { actor, nonce: proof.nonce };
  }
}
