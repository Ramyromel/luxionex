import { connectorRegistry } from "@/core/registry/connectors";
import { decisionEngine } from "@/core/decision/DecisionEngine";

class Router {
  async dispatch(type: string, payload?: unknown) {
    if (typeof type !== "string") {
      return { ok: false, stage: "router", reason: "Invalid operation identifier" };
    }

    // Reject extra path segments; do not silently truncate "github.repo.extra".
    const match = /^([a-z][a-z0-9_-]*)\.([a-z][a-z0-9_-]*)$/.exec(type);
    if (!match) {
      return { ok: false, stage: "router", reason: "Invalid operation identifier" };
    }

    const [, connector, action] = match;
    const decision = await decisionEngine.evaluate({ connector, action, payload });

    if (!decision.allow) {
      return { ok: false, stage: "decision", reason: decision.reason };
    }

    const target = connectorRegistry.get(connector);
    if (!target) {
      return { ok: false, stage: "router", reason: "Connector not found" };
    }

    return target.execute(action, payload);
  }
}

export const router = new Router();
