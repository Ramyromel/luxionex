import { decisionEngine } from "@/core/engine/DecisionEngine";
import { executiveAgent } from "@/core/agents/executive";
import { isAuthorizedBearer } from "@/core/security/api-auth";
import { readBoundedText } from "@/core/security/bounded-request";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const MIN_API_TOKEN_LENGTH = 32;

function json(body: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("Vary", "Authorization");
  return Response.json(body, { ...init, headers });
}

export async function POST(req: Request): Promise<Response> {
  const apiToken = process.env.LUXIONEX_API_TOKEN ?? "";
  if (apiToken.length < MIN_API_TOKEN_LENGTH) {
    return json({ error: "Agent API is not configured." }, { status: 503 });
  }

  if (!isAuthorizedBearer(req.headers.get("authorization"), apiToken)) {
    return json({ error: "Unauthorized." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return json({ error: "Content-Type must be application/json." }, { status: 415 });
  }

  const contentLength = req.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return json({ error: "Invalid Content-Length." }, { status: 400 });
    if (Number(contentLength) > MAX_BODY_BYTES) return json({ error: "Request body too large." }, { status: 413 });
  }

  const bounded = await readBoundedText(req, MAX_BODY_BYTES);
  if (!bounded.ok) {
    const tooLarge = bounded.reason === "too_large";
    return json({ error: tooLarge ? "Request body too large." : "Invalid request body." }, { status: tooLarge ? 413 : 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(bounded.text);
  } catch {
    return json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const decision = decisionEngine.decide(body);
  if (!decision.allowed) return json({ decision }, { status: 400 });

  try {
    // Preserve the validated payload. The previous route dropped it here.
    const result = await executiveAgent.execute(decision.route, decision.payload);
    if (result && typeof result === "object" &&
        ((result as Record<string, unknown>).ok === false ||
         (result as Record<string, unknown>).success === false)) {
      return json({ decision, result }, { status: 502 });
    }
    return json({ decision, result }, { status: 200 });
  } catch {
    return json({ error: "The requested operation could not be completed." }, { status: 502 });
  }
}
