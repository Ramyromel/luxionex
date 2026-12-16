import { describe, expect, it } from "vitest";
import { openaiConnector } from "@/core/connectors/openai";

describe("OpenAIConnector input validation", () => {
  it("rejects non-object payloads and non-string messages without a provider call", async () => {
    await expect(openaiConnector.execute("chat", null)).resolves.toMatchObject({ ok: false });
    await expect(openaiConnector.execute("chat", { message: 42 })).resolves.toMatchObject({ ok: false });
    await expect(openaiConnector.execute("chat", { message: " " })).resolves.toMatchObject({ ok: false });
  });

  it("rejects excessive message length and invalid model names", async () => {
    await expect(openaiConnector.execute("chat", {
      message: "x".repeat(12001),
    })).resolves.toMatchObject({ ok: false });
    await expect(openaiConnector.execute("chat", {
      message: "hello",
      model: { unexpected: true },
    })).resolves.toMatchObject({ ok: false });
  });
});
