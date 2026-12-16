import { describe, expect, it } from "vitest";
import { readBoundedBody } from "@/core/api/readBoundedBody";

function makeStreamRequest(
  chunks: Uint8Array[],
  headers?: HeadersInit,
) {
  let pulls = 0;
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        pulls += 1;
        const next = chunks.shift();
        if (next) controller.enqueue(next);
        else controller.close();
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );

  const request = new Request("https://example.test", {
    method: "POST",
    headers,
    body,
    duplex: "half",
  } as RequestInit);

  return {
    request,
    getPulls: () => pulls,
    wasCancelled: () => cancelled,
  };
}

describe("readBoundedBody", () => {
  it("reads a body within the byte limit, including split UTF-8 sequences", async () => {
    const bytes = new TextEncoder().encode('{"value":"€"}');
    const split = bytes.indexOf(0xe2);
    const { request } = makeStreamRequest([
      bytes.slice(0, split + 1),
      bytes.slice(split + 1, split + 2),
      bytes.slice(split + 2),
    ]);
    await expect(readBoundedBody(request, 32)).resolves.toEqual({
      ok: true,
      text: '{"value":"€"}',
    });
  });

  it("rejects an oversized streamed body without Content-Length and cancels", async () => {
    const stream = makeStreamRequest([
      new Uint8Array(8),
      new Uint8Array(8),
      new Uint8Array(8),
      new Uint8Array(1),
    ]);
    const result = await readBoundedBody(stream.request, 16);
    expect(result).toEqual({ ok: false, status: 413, error: "BODY_TOO_LARGE" });
    expect(stream.wasCancelled()).toBe(true);
    expect(stream.getPulls()).toBe(3);
    expect(stream.request.body?.locked).toBe(false);
  });

  it("enforces the streamed limit even when Content-Length understates the body", async () => {
    const stream = makeStreamRequest(
      [new Uint8Array(8), new Uint8Array(8), new Uint8Array(1)],
      { "content-length": "1" },
    );
    const result = await readBoundedBody(stream.request, 16);
    expect(result).toEqual({ ok: false, status: 413, error: "BODY_TOO_LARGE" });
    expect(stream.wasCancelled()).toBe(true);
  });

  it("rejects an oversized declared length before reading", async () => {
    const stream = makeStreamRequest(
      [new TextEncoder().encode("{}")],
      { "content-length": "999" },
    );
    await expect(readBoundedBody(stream.request, 8)).resolves.toEqual({
      ok: false,
      status: 413,
      error: "BODY_TOO_LARGE",
    });
    expect(stream.getPulls()).toBe(0);
  });

  it("rejects invalid UTF-8", async () => {
    const { request } = makeStreamRequest([new Uint8Array([0xc3, 0x28])]);
    await expect(readBoundedBody(request, 8)).resolves.toEqual({
      ok: false,
      status: 400,
      error: "INVALID_UTF8",
    });
  });
});
