import { afterEach, describe, expect, it, vi } from "vitest";
import { isAuthorized } from "@/core/api/auth";

const TOKEN = "a".repeat(48);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("API bearer authentication", () => {
  it("rejects missing or weak server configuration", () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", "");
    expect(isAuthorized(new Request("https://example.test"))).toBe(false);
    vi.stubEnv("LUXIONEX_API_TOKEN", "short");
    expect(isAuthorized(new Request("https://example.test", {
      headers: { authorization: "Bearer short" },
    }))).toBe(false);
  });

  it("accepts only an exact configured bearer token", () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN);
    expect(isAuthorized(new Request("https://example.test", {
      headers: { authorization: `Bearer ${TOKEN}` },
    }))).toBe(true);
    expect(isAuthorized(new Request("https://example.test", {
      headers: { authorization: `bearer ${TOKEN}` },
    }))).toBe(false);
    expect(isAuthorized(new Request("https://example.test", {
      headers: { authorization: `Bearer ${"b".repeat(48)}` },
    }))).toBe(false);
  });
});
