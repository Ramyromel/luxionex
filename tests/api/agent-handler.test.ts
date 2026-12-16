import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentHandler } from "@/core/api/agentHandler";

const TOKEN = "t".repeat(48);
const authHeaders = { authorization: `Bearer ${TOKEN}` };

beforeEach(() => vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN));
afterEach(() => vi.unstubAllEnvs());

describe("createAgentHandler", () => {
  it("authenticates before reading the body or invoking decision/execution", async () => {
    const decide = vi.fn(() => ({ allowed: true }));
    const execute = vi.fn();
    const handler = createAgentHandler({ decide, execute });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      body: "{",
    }));
    expect(response.status).toBe(401);
    expect(decide).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects an oversized streamed body before decision or execution", async () => {
    const decide = vi.fn(() => ({ allowed: true }));
    const execute = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64 * 1024 + 1));
      },
    }, { highWaterMark: 0 });
    const handler = createAgentHandler({ decide, execute });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body,
      duplex: "half",
    } as RequestInit));
    expect(response.status).toBe(413);
    expect(decide).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON before decision or execution", async () => {
    const decide = vi.fn(() => ({ allowed: true }));
    const execute = vi.fn();
    const handler = createAgentHandler({ decide, execute });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body: "{",
    }));
    expect(response.status).toBe(400);
    expect(decide).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it("does not call the executor for a denied decision", async () => {
    const execute = vi.fn();
    const handler = createAgentHandler({
      decide: () => ({ allowed: false, reason: "denied" }),
      execute,
    });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ type: "github.createIssue" }),
    }));
    expect(response.status).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns 501 when the allowed route has no implemented executor", async () => {
    const handler = createAgentHandler({
      decide: () => ({ allowed: true }),
    });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ type: "github.repo" }),
    }));
    expect(response.status).toBe(501);
    expect(await response.json()).toMatchObject({
      ok: false,
      result: { executed: false, error: "EXECUTION_NOT_IMPLEMENTED" },
    });
  });

  it("does not treat an unverified executor response as success", async () => {
    const handler = createAgentHandler({
      decide: () => ({ allowed: true }),
      execute: () => ({ success: true }),
    });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body: "{}",
    }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "EXECUTION_NOT_CONFIRMED",
    });
  });

  it("does not expose executor exception details", async () => {
    const handler = createAgentHandler({
      decide: () => ({ allowed: true }),
      execute: () => { throw new Error("secret internal detail"); },
    });
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: authHeaders,
      body: "{}",
    }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret internal detail");
  });
});
