import { connectorManager } from "@/core/manager/ConnectorManager";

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
    return connectorManager.execute(connector, action, payload);
  }
}

export const router = new Router();
