import { logger } from "@/core/logger";
import { eventBus } from "@/core/events";
import { planner } from "@/core/planner";
import { reviewer } from "@/core/reviewer";
import { connectorRegistry } from "@/core/registry/connectors";
import { decisionEngine } from "@/core/decision/DecisionEngine";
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

function connectorReportedFailure(result: unknown): boolean {
  if (typeof result !== "object" || result === null || Array.isArray(result)) {
    return false;
  }
  const record = result as Record<string, unknown>;
  return record.ok === false || record.success === false;
}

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
      const reason = review.findings.map((f) => f.message).join("; ");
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
      const policy = await decisionEngine.evaluate({
        connector: step.connector,
        action: step.action,
        payload: step.payload,
      });

      if (!policy.allow) {
        const reason = policy.reason ?? "Operation denied by execution policy";
        log.warn("Execution denied by policy", {
          planId: plan.id,
          stepId: step.id,
          connector: step.connector,
          action: step.action,
          reason,
        });
        results.push({ stepId: step.id, ok: false, error: reason });
        await eventBus.emit("runtime.step.error", {
          stepId: step.id,
          error: reason,
        }, "Runtime");
        continue;
      }

      const connector = connectorRegistry.get(step.connector);
      if (!connector) {
        const reason = "Connector not found";
        log.warn(reason, { stepId: step.id, connector: step.connector });
        results.push({ stepId: step.id, ok: false, error: reason });
        continue;
      }

      try {
        const result = await connector.execute(step.action, step.payload);
        const succeeded = !connectorReportedFailure(result);
        results.push({
          stepId: step.id,
          ok: succeeded,
          result,
          ...(succeeded ? {} : { error: "Connector reported failure" }),
        });
        await eventBus.emit(
          succeeded ? "runtime.step.done" : "runtime.step.error",
          {
            stepId: step.id,
            ...(succeeded ? { result } : { error: "Connector reported failure" }),
          },
          "Runtime"
        );
      } catch (err) {
        const errorType = err instanceof Error ? err.name : "UnknownError";
        log.error("Connector execution failed", { stepId: step.id, errorType });
        results.push({ stepId: step.id, ok: false, error: "Connector execution failed" });
        await eventBus.emit("runtime.step.error", {
          stepId: step.id,
          error: "Connector execution failed",
        }, "Runtime");
      }
    }

    this.status = "idle";
    const durationMs = Date.now() - start;
    const allOk = results.every((r) => (r as Record<string, unknown>).ok !== false);

    await eventBus.emit("runtime.done", { planId: plan.id, durationMs, allOk }, "Runtime");

    return {
      success: allOk,
      planId: plan.id,
      goal: input.goal,
      results,
      durationMs,
    };
  }
}

export const runtime = new Runtime();
