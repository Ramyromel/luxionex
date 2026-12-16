import { createHash, timingSafeEqual } from "node:crypto";

const MIN_TOKEN_LENGTH = 32;

export function isAuthorized(request: Request): boolean {
  const configuredToken = process.env.LUXIONEX_API_TOKEN;
  if (!configuredToken || configuredToken.length < MIN_TOKEN_LENGTH) {
    return false;
  }

  const authorization = request.headers.get("authorization");
  if (!authorization) return false;

  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match || match[1].length < MIN_TOKEN_LENGTH) return false;

  const presentedDigest = createHash("sha256").update(match[1], "utf8").digest();
  const configuredDigest = createHash("sha256").update(configuredToken, "utf8").digest();
  return timingSafeEqual(presentedDigest, configuredDigest);
}

export function unauthorizedResponse(): Response {
  return Response.json(
    { ok: false, error: "UNAUTHORIZED" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
