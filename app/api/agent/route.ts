import { decisionEngine } from "@/core/engine/DecisionEngine";
import { executiveAgent } from "@/core/agents/executive";
import { isAuthorizedBearer } from "@/core/security/api-auth";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const MIN_API_TOKEN_LENGTH = 32;

export async function POST(req: Request) {
  const apiToken = process.env.LUXIONEX_API_TOKEN ?? "";
  if (apiToken.length < MIN_API_TOKEN_LENGTH) {
    return Response.json(
      { error: "Agent API is not configured." },
      { status: 503 }
    );
  }

  if (!isAuthorizedBearer(req.headers.get("authorization"), apiToken)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const contentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return Response.json(
      { error: "Content-Type must be application/json." },
      { status: 415 }
    );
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

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return Response.json({ error: "Unable to read request body." }, { status: 400 });
  }

  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return Response.json({ error: "Request body too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const decision = decisionEngine.decide(body);
  if (!decision.allowed) {
    return Response.json({ decision }, { status: 400 });
  }

  try {
    const result = await executiveAgent.execute(
      decision.route,
      decision.payload
    );

    return Response.json({ decision, result });
  } catch {
    return Response.json(
      { error: "The requested operation could not be completed." },
      { status: 502 }
    );
  }
}
