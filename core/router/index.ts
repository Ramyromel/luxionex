import { connectorManager } from "@/core/manager/ConnectorManager";

class Router {
  async dispatch(type: string, payload?: unknown) {
    if (typeof type !== "string") {
      return { ok: false, stage: "router", reason: "INVALID_OPERATION_IDENTIFIER" };
    }

    // Require exactly one connector and one action segment.
    const match = /^([a-z][a-z0-9_-]*)\.([a-z][A-Za-z0-9_-]*)$/.exec(type);
    if (!match) {
      return { ok: false, stage: "router", reason: "INVALID_OPERATION_IDENTIFIER" };
    }

    const [, connector, action] = match;
    return connectorManager.execute(connector, action, payload);
  }
}

export const router = new Router();
