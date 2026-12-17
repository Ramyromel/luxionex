import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/trace/route";

const TOKEN = "trace-test-token-".repeat(3);
const auth = `Bearer ${TOKEN}`;

function request(method: "GET" | "POST", body?: string, authorization?: string) {
  return new Request("http://localhost/api/trace", {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(authorization ? { authorization } : {}),
    },
    ...(body !== undefined ? { body } : {}),
  });
}

describe("/api/trace", () => {
  beforeEach(() => vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN));
  afterEach(() => vi.unstubAllEnvs());

  it("does not expose trace data without authentication", async () => {
    const read = await GET(request("GET"));
    expect(read.status).toBe(401);
    expect(read.headers.get("cache-control")).toContain("no-store");
    expect((await POST(request("POST", JSON.stringify({ event: "test" })))).status).toBe(401);
  });

  it("stores only explicit trace metadata", async () => {
    const write = await POST(request("POST", JSON.stringify({
      event: "agent.completed",
      source: "test",
      correlationId: "trace-123",
      secret: "must-not-be-stored",
      payload: { apiKey: "must-not-be-stored" },
    }), auth));
    expect(write.status).toBe(202);
    const read = await GET(request("GET", undefined, auth));
    const entries = await read.json();
    const entry = entries[entries.length - 1];
    expect(entry).toMatchObject({ event: "agent.completed", source: "test", correlationId: "trace-123" });
    expect(entry.secret).toBeUndefined();
    expect(entry.payload).toBeUndefined();
  });

  it("rejects malformed trace events", async () => {
    expect((await POST(request("POST", JSON.stringify({ event: 9 }), auth))).status).toBe(400);
  });

  it("fails closed when the API token is not configured", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", "");
    expect((await GET(request("GET", undefined, auth))).status).toBe(503);
  });
});
