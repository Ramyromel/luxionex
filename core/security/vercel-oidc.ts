import "server-only";
import { createPublicKey, verify as verifySignature, type JsonWebKey } from "node:crypto";

type VercelClaims = {
  iss?: string;
  aud?: string | string[];
  sub?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  owner?: string;
  owner_id?: string;
  project?: string;
  project_id?: string;
  environment?: string;
};

type JwkSet = { keys?: Array<JsonWebKey & { kid?: string; alg?: string; use?: string }> };
let cachedKeys: { expiresAt: number; keys: JwkSet["keys"] } | undefined;

const EXPECTED_OWNER_ID = "team_50ZctUkGpwpExi38yEAOdGmT";
const EXPECTED_PROJECT_ID = "prj_OHHUXjDDCZ8YxRlULJNANMRkmXsm";
const EXPECTED_PROJECT = "luxionex";
const CLOCK_SKEW_SECONDS = 60;

function decodePart(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

async function getSigningKey(issuer: string, kid: string) {
  const now = Date.now();
  if (!cachedKeys || cachedKeys.expiresAt <= now) {
    const jwksUrl = issuer + "/.well-known/jwks";
    const response = await fetch(jwksUrl, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("JWKS unavailable");
    const body = await response.json() as JwkSet;
    if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error("Invalid JWKS");
    cachedKeys = { keys: body.keys, expiresAt: now + 5 * 60 * 1000 };
  }
  const key = cachedKeys.keys?.find((item) => item.kid === kid && item.kty === "RSA" && (!item.alg || item.alg === "RS256") && (!item.use || item.use === "sig"));
  if (!key) throw new Error("Signing key not found");
  return createPublicKey({ key, format: "jwk" });
}

export async function isTrustedVercelPreviewRequest(token: string | null): Promise<boolean> {
  if (!token || token.length > 16_384) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const header = JSON.parse(decodePart(parts[0]).toString("utf8")) as { alg?: string; kid?: string; typ?: string };
    if (header.alg !== "RS256" || typeof header.kid !== "string" || (header.typ && header.typ.toLowerCase() !== "jwt")) return false;

    const claims = JSON.parse(decodePart(parts[1]).toString("utf8")) as VercelClaims;
    if (typeof claims.owner !== "string" || !/^[a-z0-9-]+$/.test(claims.owner)) return false;
    const teamIssuer = `https://oidc.vercel.com/${claims.owner}`;
    const issuer = claims.iss === "https://oidc.vercel.com" ? claims.iss : teamIssuer;
    if (claims.iss !== issuer) return false;

    const expectedAudience = `https://vercel.com/${claims.owner}`;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const now = Math.floor(Date.now() / 1000);
    if (!audiences.includes(expectedAudience)
      || claims.owner_id !== EXPECTED_OWNER_ID
      || claims.project_id !== EXPECTED_PROJECT_ID
      || claims.project !== EXPECTED_PROJECT
      || claims.environment !== "preview"
      || claims.sub !== `owner:${claims.owner}:project:${EXPECTED_PROJECT}:environment:preview`
      || typeof claims.exp !== "number" || claims.exp <= now
      || typeof claims.iat !== "number" || claims.iat > now + CLOCK_SKEW_SECONDS
      || (typeof claims.nbf === "number" && claims.nbf > now + CLOCK_SKEW_SECONDS)) return false;

    const keyIssuer = claims.iss === "https://oidc.vercel.com" ? claims.iss : teamIssuer;
    const key = await getSigningKey(keyIssuer, header.kid);
    return verifySignature("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), key, decodePart(parts[2]));
  } catch {
    return false;
  }
}
