import { randomUUID } from "node:crypto";
import { isJsonSerializable, sha256 } from "./canonical-json.mjs";

const REQUIRED_TEXT = ["actor", "action", "resource"];

export class DecisionEngine {
  prepare(input = {}) {
    const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
    const errors = [];
    for (const field of REQUIRED_TEXT) {
      if (typeof source[field] !== "string" || source[field].trim().length === 0) {
        errors.push(`INVALID_${field.toUpperCase()}`);
      }
    }
    if (source.decisionId !== undefined && (typeof source.decisionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(source.decisionId))) {\n      errors.push("INVALID_DECISION_ID");\n    }\n    if (source.requestId !== undefined && (typeof source.requestId !== "string" || source.requestId.trim() === "")) {
      errors.push("INVALID_REQUEST_ID");
    }
    const payloadValid = source.payload === undefined || isJsonSerializable(source.payload);
    if (!payloadValid) errors.push("INVALID_PAYLOAD");

    const payload = payloadValid ? (source.payload ?? null) : null;
    return Object.freeze({
      decisionId: typeof source.decisionId === "string" && source.decisionId.trim() ? source.decisionId : randomUUID(),
      requestId: typeof source.requestId === "string" && source.requestId.trim() ? source.requestId : randomUUID(),
      actor: typeof source.actor === "string" ? source.actor.trim() : "unknown",
      action: typeof source.action === "string" ? source.action.trim() : "unknown",
      resource: typeof source.resource === "string" ? source.resource.trim() : "unknown",
      payload,
      payloadDigest: sha256(payload),
      requestedAt: new Date().toISOString(),
      valid: errors.length === 0,
      validationErrors: Object.freeze(errors),
      controlIds: Object.freeze(["LUX-CTRL-REQ-001", "LUX-CTRL-DEC-001", "LUX-CTRL-DAT-001"])
    });
  }
}

export const decisionEngine = new DecisionEngine();
