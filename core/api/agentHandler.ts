import { isAuthorized, unauthorizedResponse } from "@/core/api/auth";
import { notImplementedExecutor } from "@/core/api/agentExecutor";
import { MAX_BODY_BYTES, readBoundedBody } from "@/core/api/readBoundedBody";

type Decision = { allowed: boolean; [key: string]: unknown };
type Dependencies = {
  decide: (input: Record<string, unknown>) => Decision | Promise<Decision>;
  execute?: (decision: Decision, input: Record<string, unknown>) => unknown | Promise<unknown>;
};

function jsonError(status: number, error: string): Response {
  return Response.json(
    { ok: false, error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function createAgentHandler(dependencies: Dependencies) {
  return async function POST(request: Request): Promise<Response> {
    if (!isAuthorized(request)) return unauthorizedResponse();

    const bodyResult = await readBoundedBody(request, MAX_BODY_BYTES);
    if (!bodyResult.ok) return jsonError(bodyResult.status, bodyResult.error);

    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyResult.text);
    } catch {
      return jsonError(400, "INVALID_JSON");
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonError(400, "INVALID_REQUEST");
    }

    let decision: Decision;
    try {
      decision = await dependencies.decide(parsed as Record<string, unknown>);
    } catch {
      return jsonError(500, "DECISION_FAILED");
    }

    if (!decision || decision.allowed !== true) {
      return Response.json(
        { ok: false, decision },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const execute = dependencies.execute ?? notImplementedExecutor;
    try {
      const result = await execute(decision, parsed as Record<string, unknown>);
      if (
        result &&
        typeof result === "object" &&
        "executed" in result &&
        (result as { executed?: unknown }).executed === false
      ) {
        return Response.json(
          { ok: false, decision, result },
          { status: 501, headers: { "Cache-Control": "no-store" } },
        );
      }

      if (
        !result ||
        typeof result !== "object" ||
        !("executed" in result) ||
        (result as { executed?: unknown }).executed !== true
      ) {
        return jsonError(502, "EXECUTION_NOT_CONFIRMED");
      }

      return Response.json(
        { ok: true, executed: true, decision, result },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return jsonError(500, "EXECUTION_FAILED");
    }
  };
}
