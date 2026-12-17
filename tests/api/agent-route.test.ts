import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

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

  it("rejects unauthorized requests before attempting to parse JSON", async () => {
    const response = await POST(request("{", "Bearer incorrect"));
    expect(response.status).toBe(401);
  });

  it("rejects non-JSON and oversized request bodies", async () => {
    const auth = `Bearer ${TOKEN}`;
    expect((await POST(request("{}", auth, "text/plain"))).status).toBe(415);
    expect((await POST(request("x".repeat(16 * 1024 + 1), auth))).status).toBe(413);
  });

  it("rejects malformed JSON and unknown or non-API actions", async () => {
    const auth = `Bearer ${TOKEN}`;
    expect((await POST(request("{", auth))).status).toBe(400);
    const response = await POST(request(JSON.stringify({ type: "github.issues" }), auth));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      decision: { allowed: false, reason: "UNKNOWN_OR_NON_API_ACTION" },
    });
  });

  it("rejects extra client-controlled fields", async () => {
    const response = await POST(request(JSON.stringify({
      type: "github.repo",
      role: "admin",
      actorId: "attacker",
    }), `Bearer ${TOKEN}`));
    expect(response.status).toBe(400);
  });

  it("does not invoke the executive agent for mutations", async () => {
    const execute = vi.spyOn(executiveAgent, "execute");
    const response = await POST(request(JSON.stringify({
      type: "github.createIssue",
      payload: { title: "must not execute" },
    }), `Bearer ${TOKEN}`));
    expect(response.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
    execute.mockRestore();
  });

  it("routes the approved read-only action to the real executive agent", async () => {
    const execute = vi.spyOn(executiveAgent, "execute").mockResolvedValue({ ok: true, repository: "test" });
    const response = await POST(request(JSON.stringify({ type: "github.repo" }), `Bearer ${TOKEN}`));
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledOnce();
    expect(execute).toHaveBeenCalledWith("github.repo", undefined);
    await expect(response.json()).resolves.toMatchObject({
      decision: { allowed: true, route: "github.repo" },
      result: { ok: true, repository: "test" },
    });
    execute.mockRestore();
  });

  it("does not cache authorization-dependent responses", async () => {
    const response = await POST(request("{}", "Bearer incorrect"));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
  });
});
