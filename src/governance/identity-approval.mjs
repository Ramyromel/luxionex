import {
  createPrivateKey,
  createPublicKey,
  randomBytes,
  randomUUID,
  sign as cryptoSign,
  verify as cryptoVerify,
  createHash
} from "node:crypto";
import { canonicalJson, sha256 } from "./canonical-json.mjs";

const AUDIENCE = "luxionex-agent-runtime";
const MAX_APPROVAL_LIFETIME_MS = 5 * 60 * 1000;
const CLOCK_SKEW_MS = 30 * 1000;
const REQUIRED_FIELDS = [
  "version", "audience", "identityId", "approvalId", "nonce",
  "decisionId", "requestId", "action", "resource", "payloadDigest",
  "policyVersion", "issuedAt", "expiresAt"
];

function fingerprint(publicKey) {
  const key = publicKey?.type === "public" ? publicKey : createPublicKey(publicKey);
  if (key.asymmetricKeyType !== "ed25519") throw new TypeError("Only Ed25519 identity keys are accepted");
  return createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
}

export class TrustedIdentityRegistry {
  #identities = new Map();
  #fingerprints = new Set();

  constructor({ identities = [] } = {}) {
    for (const identity of identities) {
      if (!identity || typeof identity.identityId !== "string" || !identity.identityId.trim()) {
        throw new TypeError("identityId is required");
      }
      if (!["active", "revoked", "suspended"].includes(identity.status)) {
        throw new TypeError("Identity status must be active, revoked, or suspended");
      }
      if (!Array.isArray(identity.allowedActions) || identity.allowedActions.length === 0
          || identity.allowedActions.some((action) => typeof action !== "string" || !action.trim())) {
        throw new TypeError("Each trusted identity requires an explicit non-empty allowedActions list");
      }
      const keyFingerprint = fingerprint(identity.publicKey);
      if (identity.keyFingerprint && identity.keyFingerprint !== keyFingerprint) {
        throw new TypeError("Configured identity key fingerprint does not match public key");
      }
      if (this.#identities.has(identity.identityId)) throw new TypeError("Duplicate identityId");
      if (this.#fingerprints.has(keyFingerprint)) {
        throw new TypeError("A public key fingerprint cannot be assigned to multiple identities");
      }
      this.#fingerprints.add(keyFingerprint);
      this.#identities.set(identity.identityId, Object.freeze({
        identityId: identity.identityId,
        publicKey: identity.publicKey?.type === "public" ? identity.publicKey : createPublicKey(identity.publicKey),
        keyFingerprint,
        status: identity.status,
        allowedActions: Object.freeze([...new Set(identity.allowedActions)])
      }));
    }
  }

  revoke(identityId) {
    const identity = this.#identities.get(identityId);
    if (!identity) return false;
    this.#identities.set(identityId, Object.freeze({ ...identity, status: "revoked" }));
    return true;
  }

  suspend(identityId) {
    const identity = this.#identities.get(identityId);
    if (!identity || identity.status === "revoked") return false;
    this.#identities.set(identityId, Object.freeze({ ...identity, status: "suspended" }));
    return true;
  }

  resolve(identityId, action) {
    const identity = this.#identities.get(identityId);
    if (!identity) return { ok: false, reason: "IDENTITY_NOT_TRUSTED" };
    if (identity.status !== "active") return { ok: false, reason: "IDENTITY_NOT_ACTIVE" };
    if (!identity.allowedActions.includes(action)) return { ok: false, reason: "IDENTITY_ACTION_NOT_ALLOWED" };
    return { ok: true, identity };
  }
}

/**
 * Offline signer helper. The private key must remain with the identity owner
 * or an external signing service; never place it in the runtime or repository.
 */
export function createSignedApproval({
  proposal, identityId, privateKey, policyVersion,
  now = Date.now(), lifetimeMs = 2 * 60 * 1000, nonce
}) {
  if (!proposal?.decisionId || !proposal?.requestId || !proposal?.action || !proposal?.resource
      || !proposal?.payloadDigest || !identityId || !policyVersion) {
    throw new TypeError("A complete decision proposal, identityId, and policyVersion are required");
  }
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(lifetimeMs)
      || lifetimeMs < 1 || lifetimeMs > MAX_APPROVAL_LIFETIME_MS) {
    throw new TypeError("Approval lifetime must be between 1ms and 5 minutes");
  }
  const privateKeyObject = privateKey?.type === "private" ? privateKey : createPrivateKey(privateKey);
  if (privateKeyObject.asymmetricKeyType !== "ed25519") throw new TypeError("Only Ed25519 signing keys are accepted");
  const nonceValue = nonce ?? randomBytes(32).toString("base64url");
  if (typeof nonceValue !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(nonceValue)
      || Buffer.from(nonceValue, "base64url").length !== 32
      || Buffer.from(nonceValue, "base64url").toString("base64url") !== nonceValue) {
    throw new TypeError("nonce must encode exactly 32 random bytes using base64url");
  }
  const payload = {
    version: 1,
    audience: AUDIENCE,
    identityId,
    approvalId: randomUUID(),
    nonce: nonceValue,
    decisionId: proposal.decisionId,
    requestId: proposal.requestId,
    action: proposal.action,
    resource: proposal.resource,
    payloadDigest: proposal.payloadDigest,
    policyVersion,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + lifetimeMs).toISOString()
  };
  const signature = cryptoSign(null, Buffer.from(canonicalJson(payload)), privateKeyObject).toString("base64url");
  return Object.freeze({ payload: Object.freeze(payload), signature });
}

export function verifySignedApproval({
  approval, proposal, policyVersion, identityRegistry, now = Date.now()
}) {
  const deny = (reason) => ({ ok: false, reason });
  if (!approval || typeof approval !== "object" || !approval.payload || typeof approval.signature !== "string") {
    return deny("APPROVAL_MISSING_OR_MALFORMED");
  }
  const payload = approval.payload;
  const keys = Object.keys(payload).sort();
  if (keys.length !== REQUIRED_FIELDS.length || keys.some((key, index) => key !== [...REQUIRED_FIELDS].sort()[index])) {
    return deny("APPROVAL_SCHEMA_INVALID");
  }
  if (payload.version !== 1 || payload.audience !== AUDIENCE) return deny("APPROVAL_AUDIENCE_OR_VERSION_INVALID");
  if (typeof payload.nonce !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(payload.nonce)
      || Buffer.from(payload.nonce, "base64url").length !== 32
      || Buffer.from(payload.nonce, "base64url").toString("base64url") !== payload.nonce) {
    return deny("APPROVAL_NONCE_INVALID");
  }
  if (typeof payload.approvalId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.approvalId)) return deny("APPROVAL_ID_INVALID");

  const identityResult = identityRegistry?.resolve?.(payload.identityId, proposal.action);
  if (!identityResult?.ok) return deny(identityResult?.reason ?? "IDENTITY_REGISTRY_UNAVAILABLE");
  const { identity } = identityResult;

  const bindings = [
    ["decisionId", proposal.decisionId],
    ["requestId", proposal.requestId],
    ["action", proposal.action],
    ["resource", proposal.resource],
    ["payloadDigest", proposal.payloadDigest],
    ["policyVersion", policyVersion]
  ];
  for (const [field, expected] of bindings) {
    if (payload[field] !== expected) return deny(`APPROVAL_BINDING_MISMATCH_${field.toUpperCase()}`);
  }

  const issuedAt = Date.parse(payload.issuedAt);
  const expiresAt = Date.parse(payload.expiresAt);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt)
      || issuedAt > now + CLOCK_SKEW_MS || expiresAt <= now
      || expiresAt <= issuedAt || expiresAt - issuedAt > MAX_APPROVAL_LIFETIME_MS) {
    return deny("APPROVAL_EXPIRED_OR_INVALID_TIME");
  }

  let signature;
  try {
    signature = Buffer.from(approval.signature, "base64url");
    if (signature.length !== 64 || signature.toString("base64url") !== approval.signature) {
      return deny("APPROVAL_SIGNATURE_ENCODING_INVALID");
    }
  } catch {
    return deny("APPROVAL_SIGNATURE_ENCODING_INVALID");
  }
  let valid = false;
  try {
    valid = cryptoVerify(null, Buffer.from(canonicalJson(payload)), identity.publicKey, signature);
  } catch {
    return deny("APPROVAL_SIGNATURE_INVALID");
  }
  if (!valid) return deny("APPROVAL_SIGNATURE_INVALID");

  return {
    ok: true,
    identity: {
      identityId: identity.identityId,
      keyFingerprint: identity.keyFingerprint
    },
    approvalId: payload.approvalId,
    nonceDigest: sha256({ identityId: identity.identityId, nonce: payload.nonce })
  };
}
