export type ActorRecord = Readonly<{
  actorId: string;
  keyId: string;
  publicKeyPem: string;
  status: "active" | "revoked" | "suspended";
  roles: readonly string[];
  scopes: readonly string[];
}>;

export type IdentityProof = Readonly<{
  actorId: string;
  keyId: string;
  requestId: string;
  actionId: string;
  resource: string;
  payloadDigest: string;
  issuedAt: number;
  nonce: string;
  signature: string;
}>;

export type ApprovalRecord = Readonly<{
  approvalId: string;
  approverActorId: string;
  approverKeyId: string;
  requestId: string;
  actionId: string;
  resource: string;
  payloadDigest: string;
  policyVersion: string;
  nonce: string;
  expiresAt: number;
  signature: string;
  consumedAt: number | null;
}>;

export type ApprovalProof = Readonly<{
  approvalId: string;
}>;

export type GovernanceRequest = Readonly<{
  requestId: string;
  actionId: string;
  resource: string;
  payload: unknown;
  policyVersion: string;
}>;

export type ExecutionAuthorization = Readonly<{
  identity: IdentityProof;
  approval: ApprovalProof;
}>;

export type ExecutionIntent = Readonly<{
  request: GovernanceRequest;
  actorId: string;
  identityKeyId: string;
  identityNonce: string;
  approvalId: string;
  approverKeyId: string;
  payloadDigest: string;
}>;

export type EvidenceOutcome = Readonly<{
  requestId: string;
  actorId: string;
  actionId: string;
  resource: string;
  payloadDigest: string;
  intentEvidenceId: string;
  outcome: "succeeded" | "failed" | "indeterminate";
  resultDigest?: string;
  errorCode?: string;
}>;

export interface GovernanceStore {
  getActor(actorId: string): Promise<ActorRecord | null>;
  getApproval(approvalId: string): Promise<ApprovalRecord | null>;
  prepareExecution(intent: ExecutionIntent): Promise<{ evidenceId: string }>;
  appendOutcome(outcome: EvidenceOutcome): Promise<{ evidenceId: string }>;
}

export type VerifiedIdentity = Readonly<{
  actor: ActorRecord;
  nonce: string;
}>;

export type VerifiedApproval = Readonly<{
  approval: ApprovalRecord;
  approver: ActorRecord;
}>;
