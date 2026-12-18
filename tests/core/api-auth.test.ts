import { describe, expect, it } from "vitest";
import { isAuthorizedBearer, MIN_BEARER_TOKEN_LENGTH } from "@/core/security/api-auth";

const TOKEN = "a".repeat(48);

describe("API bearer authentication", () => {
  it("exports one shared minimum token policy and accepts the exact boundary", () => {
    expect(MIN_BEARER_TOKEN_LENGTH).toBe(32);
    expect(isAuthorizedBearer(`Bearer ${"a".repeat(32)}`, "a".repeat(32))).toBe(true);
    expect(isAuthorizedBearer(`Bearer ${"a".repeat(31)}`, "a".repeat(31))).toBe(false);
  });

  it("accepts only a matching bearer token of sufficient length", () => {
    expect(isAuthorizedBearer(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
  });

  it("rejects missing, malformed, short, and incorrect tokens", () => {
    expect(isAuthorizedBearer(null, TOKEN)).toBe(false);
    expect(isAuthorizedBearer(TOKEN, TOKEN)).toBe(false);
    expect(isAuthorizedBearer("Basic abc", TOKEN)).toBe(false);
    expect(isAuthorizedBearer("Bearer wrong", TOKEN)).toBe(false);
    expect(isAuthorizedBearer(`Bearer ${TOKEN}`, "short")).toBe(false);
  });
});
