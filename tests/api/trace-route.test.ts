import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/trace/route";

const TOKEN = "z".repeat(48);
const headers = { authorization: `Bearer ${TOKEN}` };

afterEach(() => vi.unstubAllEnvs());

describe("/api/trace", () => {
  it("requires authentication for both read and write", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN);
    expect((await GET(new Request("https://example.test"))).status).toBe(401);
    expect((await POST(new Request("https://example.test", {
      method: "POST",
      body: "{}",
    }))).status).toBe(401);
  });

  it("rejects non-object JSON and ignores caller-supplied system fields", async () => {
    vi.stubEnv("LUXIONEX_API_TOKEN", TOKEN);
    const invalid = await POST(new Request("https://example.test", {
      method: "POST",
      headers,
      body: "[]",
    }));
    expect(invalid.status).toBe(400);

    const accepted = await POST(new Request("https://example.test", {
      method: "POST",
      headers,
      body: JSON.stringify({ id: "caller-id", timestamp: 1, event: "test" }),
    }));
    expect(accepted.status).toBe(200);

    const listed = await GET(new Request("https://example.test", { headers }));
    const records = await listed.json();
    const record = records[records.length - 1];
    expect(record.id).not.toBe("caller-id");
    expect(record.timestamp).toBeGreaterThan(1);
    expect(record.event).toBe("test");
  });
});
