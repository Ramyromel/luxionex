import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_BEARER_TOKEN_LENGTH = 32;

export function isAuthorizedBearer(
  authorization: string | null,
  expectedToken: string
): boolean {
  if (expectedToken.length < MIN_BEARER_TOKEN_LENGTH || !authorization) {
    return false;
  }

  const match = /^Bearer\\s+([^\\s]+)$/i.exec(authorization);
  if (!match) return false;

  const expectedDigest = createHash("sha256").update(expectedToken).digest();
  const receivedDigest = createHash("sha256").update(match[1]).digest();
  return timingSafeEqual(expectedDigest, receivedDigest);
}
