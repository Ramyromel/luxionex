import { logger } from "@/core/logger";
import { eventBus } from "@/core/events";
import { planner } from "@/core/planner";
import { reviewer } from "@/core/reviewer";
import { connectorManager } from "@/core/manager/ConnectorManager";
import { policyEngine } from "@/core/governance/PolicyEngine";
import type { PlanInput, PlanStep } from "@/core/planner";
import type { Connector } from "@/core/interfaces/connector";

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
const MAX_PLAN_STEPS = 10;

function connectorReportedFailure(result: unknown): boolean {
  if (result === null || result === undefined || typeof result !== "object") return true;
  if (Array.isArray(result)) return false;
  const record = result as Record<string, unknown>;
  return record.ok === false || record.success === false;
}

function validStep(step: unknown): step is PlanStep {
  if (typeof step !== "object" || step === null || Array.isArray(step)) return false;
  const record = step as Record<string, unknown>;
  return (
    typeof record.id === "string" && record.id.length > 0 && record.id.length <= 128 &&
    typeof record.type === "string" && record.type.length > 0 && record.type.length <= 128 &&
    typeof record.connector === "string" && /^[a-z][a-z0-9_-]{0,63}$/.test(record.connector) &&
    typeof record.action === "string" && /^[a-z][a-z0-9_-]{0,63}$/.test(record.action) &&
    record.type === `${record.connector}.${record.action}` &&
    !("dependsOn" in record)
  );
}

export class Runtime {
  private status: RuntimeStatus = "idle";
  private activeRuns = 0;

  getStatus(): RuntimeStatus {
    return this.status;
  }

  private async emitTelemetry(type: string, payload?: unknown): Promise<void> {
    try {
      await eventBus.emit(type, payload, "Runtime");
    } catch {
      // Telemetry handlers must never change authorization or execution outcomes.
      log.warn("Telemetry handler failed", { eventType: type });
    }
  }

  async run(input: PlanInput): Promise<ExecutionResult> {
    const start = Date.now();
    this.activeRuns += 1;
    this.status = "running";
    let planId = "unavailable";
    let goal = typeof input?.goal === "string" ? input.goal.slice(0, 1000) : "";

    try {
      await this.emitTelemetry("runtime.start", { goalLength: goal.length });
      const plan = planner.plan(input);
      planId = plan.id;
      goal = typeof plan.goal === "string" ? plan.goal.slice(0, 1000) : "";

      if (!Array.isArray(plan.steps) || plan.steps.length === 0 ||
          plan.steps.length > MAX_PLAN_STEPS || !plan.steps.every(validStep)) {
        return {
          success: false, planId, goal, results: [],
          blockedBy: "Invalid or unsupported execution plan",
          durationMs: Date.now() - start,
        };
      }

      const review = reviewer.review(plan);
      if (!review.passed) {
        const reason = review.findings.map((finding) => finding.message).join("; ");
        log.warn("Plan blocked by reviewer", { planId, reason });
        await this.emitTelemetry("runtime.blocked", { planId });
        return { success: false, planId, goal, results: [], blockedBy: reason, durationMs: Date.now() - start };
      }

      // Preflight every step before the first side effect. Capture exact connector instances.
      const preflight = await Promise.all(plan.steps.map(async (step) => ({
        step,
        policy: policyEngine.evaluate({ connector: step.connector, action: step.action, payload: step.payload }),
        connector: connectorManager.get(step.connector),
      })));

      const denied = preflight.find(({ policy }) => !policy.allow);
      const missing = preflight.find(({ connector }) => !connector);
      if (denied || missing) {
        const reason = denied?.policy.reason ?? "CONNECTOR_NOT_FOUND";
        log.warn("Plan rejected during preflight", { planId, reason });
        await this.emitTelemetry("runtime.blocked", { planId });
        return {
          success: false,
          planId,
          goal,
          results: plan.steps.map((step) => ({ stepId: step.id, ok: false, error: "PLAN_REJECTED_BEFORE_EXECUTION" })),
          blockedBy: reason,
          durationMs: Date.now() - start,
        };
      }

      const results: Array<{ stepId: string; ok: boolean; result?: unknown; error?: string }> = [];
      for (const item of preflight) {
        const { step, connector } = item;
        if (!connector) throw new Error("Preflight invariant violated.");
        try {
          const result = await connectorManager.execute(step.connector, step.action, step.payload, connector);
          const succeeded = !connectorReportedFailure(result);
          results.push({
            stepId: step.id,
            ok: succeeded,
            result,
            ...(succeeded ? {} : { error: "CONNECTOR_REPORTED_FAILURE" }),
          });
          await this.emitTelemetry(succeeded ? "runtime.step.done" : "runtime.step.error", { stepId: step.id });
        } catch (error) {
          const errorType = error instanceof Error ? error.name : "UnknownError";
          log.error("Connector execution failed", { stepId: step.id, errorType });
          results.push({ stepId: step.id, ok: false, error: "CONNECTOR_EXECUTION_FAILED" });
          await this.emitTelemetry("runtime.step.error", { stepId: step.id });
        }
      }

      const success = results.length === plan.steps.length && results.every((result) => result.ok);
      const durationMs = Date.now() - start;
      await this.emitTelemetry("runtime.done", { planId, durationMs, success });
      return { success, planId, goal, results, durationMs };
    } catch (error) {
      const errorType = error instanceof Error ? error.name : "UnknownError";
      log.error("Runtime execution aborted", { errorType });
      return {
        success: false, planId, goal, results: [],
        blockedBy: "Runtime could not safely complete the request",
        durationMs: Date.now() - start,
      };
    } finally {
      this.activeRuns = Math.max(0, this.activeRuns - 1);
      this.status = this.activeRuns > 0 ? "running" : "idle";
    }
  }
}

export const runtime = new Runtime();
