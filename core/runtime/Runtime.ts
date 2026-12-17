import { logger } from "@/core/logger";
import { eventBus } from "@/core/events";
import { planner } from "@/core/planner";
import { reviewer } from "@/core/reviewer";
import { connectorManager } from "@/core/manager/ConnectorManager";
import type { PlanInput } from "@/core/planner";

export type RuntimeStatus = "idle" | "running" | "stopped";

export type ExecutionResult = {
  success: boolean;
  planId: string;
  goal: string;
  results: unknown[];
  blockedBy?: string;
  durationMs: number;
};

const log = logger.child("Runtime");

export class Runtime {
  private status: RuntimeStatus = "idle";

  getStatus(): RuntimeStatus {
    return this.status;
  }

  async run(input: PlanInput): Promise<ExecutionResult> {
    const start = Date.now();
    this.status = "running";
    await eventBus.emit("runtime.start", { goal: input.goal }, "Runtime");

    const plan = planner.plan(input);
    log.info("Executing plan", { planId: plan.id, steps: plan.steps.length });
    const review = reviewer.review(plan);

    if (!review.passed) {
      this.status = "idle";
      const reason = review.findings.map((finding) => finding.message).join("; ");
      log.warn("Plan blocked by reviewer", { planId: plan.id, reason });
      await eventBus.emit("runtime.blocked", { planId: plan.id, reason }, "Runtime");
      return {
        success: false,
        planId: plan.id,
        goal: input.goal,
        results: [],
        blockedBy: reason,
        durationMs: Date.now() - start,
      };
    }

    const results: unknown[] = [];
    for (const step of plan.steps) {
      try {
        // Runtime and HTTP API now share ConnectorManager's mandatory policy gate.
        const result = await connectorManager.execute(step.connector, step.action, step.payload);
        const denied = result !== null && typeof result === "object" &&
          ((result as Record<string, unknown>).ok === false ||
           (result as Record<string, unknown>).success === false);
        results.push({ stepId: step.id, ok: !denied, result });
        if (denied) {
          await eventBus.emit("runtime.step.error", { stepId: step.id, error: "POLICY_OR_CONNECTOR_DENIED" }, "Runtime");
        } else {
          await eventBus.emit("runtime.step.done", { stepId: step.id, result }, "Runtime");
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown execution error";
        log.error("Runtime step failed", { stepId: step.id, message });
        results.push({ stepId: step.id, ok: false, error: "STEP_EXECUTION_FAILED" });
        await eventBus.emit("runtime.step.error", { stepId: step.id, error: "STEP_EXECUTION_FAILED" }, "Runtime");
      }
    }

    this.status = "idle";
    const durationMs = Date.now() - start;
    const allOk = results.every((result) => (result as Record<string, unknown>).ok === true);
    await eventBus.emit("runtime.done", { planId: plan.id, durationMs, allOk }, "Runtime");

    return { success: allOk, planId: plan.id, goal: input.goal, results, durationMs };
  }
}

export const runtime = new Runtime();
