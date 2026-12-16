import { createAgentHandler } from "@/core/api/agentHandler";
import { notImplementedExecutor } from "@/core/api/agentExecutor";
import { decisionEngine } from "@/core/engine/DecisionEngine";

export const POST = createAgentHandler({
  decide: (input) => decisionEngine.decide(input),
  execute: async () => notImplementedExecutor(),
});
