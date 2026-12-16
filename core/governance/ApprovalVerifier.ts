import { createPublicKey, verify as verifySignature } from "node:crypto";
import { canonicalJson } from "@/core/governance/Canonical";
import type {
  GovernanceRequest,
  GovernanceStore,
  VerifiedApproval,
} from "@/core/governance/GovernanceTypes";

export class ApprovalVerifier {
  constructor(private readonly store: GovernanceStore) {}

  async verify(
    approvalId: string,
    request: GovernanceRequest,
    payloadDigest: string,
    now = Date.now()
  ): Promise<VerifiedApproval> {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(approvalId)) {
      throw new Error("APPROVAL_ID_INVALID");
    }

    const approval = await this.store.getApproval(approvalId);
    if (!approval || approval.consumedAt !== null) {
      throw new Error("APPROVAL_UNAVAILABLE");
    }
    if (
      approval.requestId !== request.requestId ||
      approval.actionId !== request.actionId ||
      approval.resource !== request.resource ||
      approval.payloadDigest !== payloadDigest ||
      approval.policyVersion !== request.policyVersion
    ) {
      throw new Error("APPROVAL_CONTEXT_MISMATCH");
    }
    if (!Number.isSafeInteger(approval.expiresAt) || approval.expiresAt <= now) {
      throw new Error("APPROVAL_EXPIRED");
    }

    const approver = await this.store.getActor(approval.approverActorId);
    if (!approver || approver.status !== "active") {
      throw new Error("APPROVER_NOT_ACTIVE");
    }
    if (!approver.roles.includes("approver") || !approver.scopes.includes(request.actionId)) {
      throw new Error("APPROVER_SCOPE_DENIED");
    }

    let valid = false;
    try {
      const publicKey = createPublicKey(approver.publicKeyPem);
      const signed = canonicalJson({
        approvalId: approval.approvalId,
        approverActorId: approval.approverActorId,
        requestId: approval.requestId,
        actionId: approval.actionId,
        resource: approval.resource,
        payloadDigest: approval.payloadDigest,
        policyVersion: approval.policyVersion,
        nonce: approval.nonce,
        expiresAt: approval.expiresAt,
      });
      valid = verifySignature(
        null,
        Buffer.from(signed, "utf8"),
        publicKey,
        Buffer.from(approval.signature, "base64")
      );
    } catch {
      valid = false;
    }

    if (!valid) throw new Error("APPROVAL_SIGNATURE_INVALID");
    return { approval, approver };
  }
}
