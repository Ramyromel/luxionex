import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/agent/route";

const TOKEN = "r".repeat(48);

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/agent", () => {
  it("fails closed when the API token is not configured", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", "");
    const response = await POST(new Request("https://example.test/api/agent", {
      method: "POST",
      body: JSON.stringify({ type: "github.repo" }),
    }));
    expect(response.status).toBe(401);
  });

  it("denies mutations and does not report them as executed", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN);
    const response = await POST(new Request("https://example.test/api/agent", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ type: "github.createIssue" }),
    }));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ ok: false });
  });

  it("returns 501 for the allowed read route because no executor is connected", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN);
    const response = await POST(new Request("https://example.test/api/agent", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ type: "github.repo" }),
    }));
    expect(response.status).toBe(501);
    expect(await response.json()).toMatchObject({
      result: { executed: false, error: "EXECUTION_NOT_IMPLEMENTED" },
    });
  });
});
