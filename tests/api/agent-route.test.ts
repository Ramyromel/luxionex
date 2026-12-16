import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/agent/route";
import { executiveAgent } from "@/core/agents/executive";

const TOKEN = "agent-test-token-".repeat(3);

function request(body: string, authorization?: string, contentType = "application/json") {
  return new Request("http://localhost/api/agent", {
    method: "POST",
    headers: {
      "content-type": contentType,
      ...(authorization ? { authorization } : {}),
    },
    body,
  });
}

describe("POST /api/agent", () => {
  beforeEach(() => vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN));
  afterEach(() => vi.unstubAllEnvs());

  it("fails closed when the API token is not configured", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", "");
    const response = await POST(request(JSON.stringify({ type: "github.repo" }), `Bearer ${TOKEN}`));
    expect(response.status).toBe(503);
  });

  it("rejects requests without valid authentication before parsing the body", async () => {
    const response = await POST(request("{", "Bearer wrong"));
    expect(response.status).toBe(401);
  });

  it("rejects non-JSON requests and oversized bodies", async () => {
    const auth = `Bearer ${TOKEN}`;
    expect((await POST(request("{}", auth, "text/plain"))).status).toBe(415);
    expect((await POST(request("x".repeat(16 * 1024 + 1), auth))).status).toBe(413);
  });

  it("rejects malformed JSON and routes outside the allowlist", async () => {
    const auth = `Bearer ${TOKEN}`;
    expect((await POST(request("{", auth))).status).toBe(400);
    const response = await POST(request(JSON.stringify({ type: "admin.execute" }), auth));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      decision: { allowed: false },
    });
  });

  it("denies valid GitHub mutations before invoking the executive agent", async () => {
    const execute = vi.spyOn(executiveAgent, "execute");
    try {
      const response = await POST(request(JSON.stringify({
        type: "github.createIssue",
        payload: { title: "valid", body: "must not execute" },
      }), `Bearer ${TOKEN}`));
      expect(response.status).toBe(400);
      expect(execute).not.toHaveBeenCalled();
    } finally {
      execute.mockRestore();
    }
  });

  it("rejects invalid issue payloads before calling a connector", async () => {
    const response = await POST(request(JSON.stringify({
      type: "github.createIssue",
      payload: { title: 42 },
    }), `Bearer ${TOKEN}`));
    expect(response.status).toBe(400);
  });

  it("marks all responses as non-cacheable", async () => {
    const response = await POST(request("{}", "Bearer wrong"));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
  });
});
