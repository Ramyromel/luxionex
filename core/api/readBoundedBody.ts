export type BoundedBodyResult =
  | { ok: true; text: string }
  | { ok: false; status: 400 | 413; error: "BODY_TOO_LARGE" | "INVALID_UTF8" | "BODY_READ_FAILED" };

export const MAX_BODY_BYTES = 64 * 1024;

/**
 * Reads incrementally. The streamed byte count is authoritative; Content-Length
 * is only an optional early-rejection hint. The function never retains more
 * than maxBytes of decoded body text.
 */
export async function readBoundedBody(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<BoundedBodyResult> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError("maxBytes must be a non-negative safe integer");
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, status: 413, error: "BODY_TOO_LARGE" };
    }
  }

  if (!request.body) return { ok: true, text: "" };

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytesRead = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      if (value.byteLength > maxBytes - bytesRead) {
        try {
          await reader.cancel("Request body exceeds configured limit");
        } catch {
          // Preserve the deterministic size rejection if cancellation races.
        }
        return { ok: false, status: 413, error: "BODY_TOO_LARGE" };
      }

      bytesRead += value.byteLength;
      try {
        text += decoder.decode(value, { stream: true });
      } catch {
        try {
          await reader.cancel("Request body is not valid UTF-8");
        } catch {
          // The decoding failure remains authoritative.
        }
        return { ok: false, status: 400, error: "INVALID_UTF8" };
      }
    }

    try {
      text += decoder.decode();
    } catch {
      return { ok: false, status: 400, error: "INVALID_UTF8" };
    }
    return { ok: true, text };
  } catch {
    return { ok: false, status: 400, error: "BODY_READ_FAILED" };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // A stream implementation may already have released the lock.
    }
  }
}
