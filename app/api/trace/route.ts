import { isAuthorized, unauthorizedResponse } from "@/core/api/auth";
import { MAX_BODY_BYTES, readBoundedBody } from "@/core/api/readBoundedBody";

type TraceRecord = Record<string, unknown> & { id: string; timestamp: number };
const traceBuffer: TraceRecord[] = [];
const MAX_TRACES = 500;

function errorResponse(status: number, error: string): Response {
  return Response.json(
    { ok: false, error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) return unauthorizedResponse();

  const body = await readBoundedBody(request, MAX_BODY_BYTES);
  if (!body.ok) return errorResponse(body.status, body.error);

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return errorResponse(400, "INVALID_JSON");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return errorResponse(400, "INVALID_TRACE");
  }

  const { id: _ignoredId, timestamp: _ignoredTimestamp, ...safeRecord } =
    parsed as Record<string, unknown>;
  traceBuffer.push({
    ...safeRecord,
    id: crypto.randomUUID(),
    timestamp: Date.now(),
  });
  if (traceBuffer.length > MAX_TRACES) {
    traceBuffer.splice(0, traceBuffer.length - MAX_TRACES);
  }

  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request)) return unauthorizedResponse();
  return Response.json(traceBuffer, { headers: { "Cache-Control": "no-store" } });
}
