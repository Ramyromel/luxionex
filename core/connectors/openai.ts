import "server-only";
import OpenAI from "openai";
import type { Connector } from "@/core/interfaces/connector";
import { connectorRegistry } from "@/core/registry/connectors";
import { logger } from "@/core/logger";
import { env } from "@/core/services/env";

const log = logger.child("OpenAIConnector");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class OpenAIConnector implements Connector {
  name = "openai";
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    if (!this.client) {
      if (!env.openai.apiKey) {
        throw new Error("OPENAI_API_KEY is not configured.");
      }
      this.client = new OpenAI({ apiKey: env.openai.apiKey, timeout: 15000, maxRetries: 1 });
    }
    return this.client;
  }

  async execute(action: string, payload?: unknown): Promise<unknown> {
    switch (action) {
      case "chat":
        return this.chat(payload);
      case "models":
        return this.listModels();
      default:
        return { ok: false, error: "Unknown OpenAI action." };
    }
  }

  private async chat(payload?: unknown): Promise<unknown> {
    if (!isRecord(payload)) {
      return { ok: false, error: "Invalid chat payload." };
    }

    const message = payload.message;
    const model = payload.model ?? "gpt-4o-mini";
    if (
      typeof message !== "string" ||
      message.trim().length === 0 ||
      message.length > 12000 ||
      typeof model !== "string" ||
      !/^[A-Za-z0-9._-]{1,80}$/.test(model)
    ) {
      return { ok: false, error: "Invalid chat message or model." };
    }

    // Do not place user prompt content in application logs.
    log.debug("chat request", { model, messageLength: message.length });

    try {
      const response = await this.getClient().chat.completions.create({
        model,
        messages: [{ role: "user", content: message }],
      });

      const content = response.choices[0]?.message?.content ?? "";
      return { ok: true, content, model, usage: response.usage };
    } catch (err) {
      const errorType = err instanceof Error ? err.name : "UnknownError";
      log.error("chat failed", { errorType });
      return { ok: false, error: "OpenAI request failed." };
    }
  }

  private async listModels(): Promise<unknown> {
    try {
      const models = await this.getClient().models.list();
      return { ok: true, models: models.data.map((model) => model.id) };
    } catch (err) {
      const errorType = err instanceof Error ? err.name : "UnknownError";
      log.error("listModels failed", { errorType });
      return { ok: false, error: "OpenAI model listing failed." };
    }
  }
}

export const openaiConnector = new OpenAIConnector();
connectorRegistry.register(openaiConnector);
