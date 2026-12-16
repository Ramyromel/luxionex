export type BoundedBodyResult =
  | { ok: true; text: string }
  | { ok: false; status: 400 | 413; error: "BODY_TOO_LARGE" | "INVALID_UTF8" | "BODY_READ_FAILED" };

export const MAX_BODY_BYTES = 64 * 1024;

/**
 * Reads a request stream incrementally and never retains more than maxBytes
 * of decoded request content. Content-Length is only an early-rejection hint;
 * the streamed byte count is authoritative.
 */
export async function readBoundedBody(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<BoundedBodyResult> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, status: 413, error: "BODY_TOO_LARGE" };
    }
  }

  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError("maxBytes must be a non-negative safe integer");
  }

  if (!request.body) {
    return { ok: true, text: "" };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytesRead = 0;
  let text = "";
  let cancelled = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (value.byteLength > maxBytes - bytesRead) {
        cancelled = true;
        try {
          await reader.cancel("Request body exceeds configured limit");
        } catch {
          // The size rejection remains authoritative if cancellation races a stream error.
        }
        return { ok: false, status: 413, error: "BODY_TOO_LARGE" };
      }

      bytesRead += value.byteLength;
      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
    return { ok: true, text };
  } catch (error) {
    if (error instanceof TypeError) {
      return { ok: false, status: 400, error: "INVALID_UTF8" };
    }
    return { ok: false, status: 400, error: "BODY_READ_FAILED" };
  } finally {
    if (!cancelled) {
      try {
        reader.releaseLock();
      } catch {
        // A completed/errored reader may already have released its lock.
      }
    }
  }
}
