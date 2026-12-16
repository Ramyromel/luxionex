import { describe, expect, it } from "vitest";
import { readBoundedText } from "@/core/security/bounded-request";

describe("readBoundedText", () => {
  it("reads a body within the configured byte limit", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: "small payload",
    });
    await expect(readBoundedText(request, 32)).resolves.toEqual({
      ok: true,
      text: "small payload",
    });
  });

  it("stops reading when the byte limit is exceeded", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: "x".repeat(33),
    });
    await expect(readBoundedText(request, 32)).resolves.toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("rejects invalid UTF-8", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: new Uint8Array([0xff, 0xfe]),
    });
    await expect(readBoundedText(request, 32)).resolves.toEqual({
      ok: false,
      reason: "invalid_encoding",
    });
  });
});
