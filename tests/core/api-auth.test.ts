import { describe, expect, it } from "vitest";
import { isAuthorizedBearer } from "@/core/security/api-auth";

const TOKEN = "a".repeat(48);

describe("API bearer authentication", () => {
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
