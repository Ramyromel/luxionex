import { isAuthorizedBearer } from "@/core/security/api-auth";
import { readBoundedText } from "@/core/security/bounded-request";

export const runtime = "nodejs";

type TraceEntry = {
  id: string;
  event: string;
  source?: string;
  correlationId?: string;
  timestamp: number;
};

const MAX_BODY_BYTES = 4 * 1024;
const MAX_ENTRIES = 100;
const MIN_API_TOKEN_LENGTH = 32;
const traceBuffer: TraceEntry[] = [];

function authorized(req: Request): boolean {
  const token = process.env.LUXIONEX_API_TOKEN ?? "";
  return (
    token.length >= MIN_API_TOKEN_LENGTH &&
    isAuthorizedBearer(req.headers.get("authorization"), token)
  );
}

function apiConfigured(): boolean {
  return (process.env.LUXIONEX_API_TOKEN ?? "").length >= MIN_API_TOKEN_LENGTH;
}

export async function POST(req: Request) {
  if (!apiConfigured()) {
    return Response.json({ error: "Trace API is not configured." }, { status: 503 });
  }
  if (!authorized(req)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return Response.json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  const contentLength = req.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\\d+$/.test(contentLength)) {
      return Response.json({ error: "Invalid Content-Length." }, { status: 400 });
    }
    if (Number(contentLength) > MAX_BODY_BYTES) {
      return Response.json({ error: "Request body too large." }, { status: 413 });
    }
  }

  const bounded = await readBoundedText(req, MAX_BODY_BYTES);
  if (!bounded.ok) {
    return Response.json(
      { error: bounded.reason === "too_large" ? "Request body too large." : "Invalid request body." },
      { status: bounded.reason === "too_large" ? 413 : 400 }
    );
  }

  let data: unknown;
  try {
    data = JSON.parse(bounded.text);
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return Response.json({ error: "Invalid trace payload." }, { status: 400 });
  }

  const record = data as Record<string, unknown>;
  if (
    typeof record.event !== "string" ||
    record.event.trim().length === 0 ||
    record.event.length > 80 ||
    (record.source !== undefined &&
      (typeof record.source !== "string" || record.source.length > 80)) ||
    (record.correlationId !== undefined &&
      (typeof record.correlationId !== "string" || record.correlationId.length > 128))
  ) {
    return Response.json({ error: "Invalid trace fields." }, { status: 400 });
  }

  const entry: TraceEntry = {
    id: crypto.randomUUID(),
    event: record.event.trim(),
    ...(typeof record.source === "string" ? { source: record.source } : {}),
    ...(typeof record.correlationId === "string"
      ? { correlationId: record.correlationId }
      : {}),
    timestamp: Date.now(),
  };

  traceBuffer.push(entry);
  if (traceBuffer.length > MAX_ENTRIES) {
    traceBuffer.splice(0, traceBuffer.length - MAX_ENTRIES);
  }

  return Response.json({ ok: true, id: entry.id }, { status: 202 });
}

export async function GET(req: Request) {
  if (!apiConfigured()) {
    return Response.json({ error: "Trace API is not configured." }, { status: 503 });
  }
  if (!authorized(req)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  return Response.json(traceBuffer);
}
