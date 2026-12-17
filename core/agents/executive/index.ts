import "server-only";
import "@/core/connectors/github";
import "@/core/connectors/openai";
import "@/core/connectors/binance";
import { router } from "@/core/router";

export class ExecutiveAgent {
  async execute(type: string, payload?: unknown) {
    return router.dispatch(type, payload);
  }
}

export const executiveAgent = new ExecutiveAgent();
