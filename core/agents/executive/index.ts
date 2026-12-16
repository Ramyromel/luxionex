export type ExecutiveExecutionResult = {
  ok: false;
  executed: false;
  error: "EXECUTION_NOT_IMPLEMENTED";
};

/**
 * The executive execution path is intentionally disabled until the governance
 * runtime, trusted identity, approval, and durable evidence controls are
 * integrated. This class must not dispatch to connectors as a placeholder.
 */
export class ExecutiveAgent {
  async execute(
    _type: string,
    _payload?: unknown,
  ): Promise<ExecutiveExecutionResult> {
    return {
      ok: false,
      executed: false,
      error: "EXECUTION_NOT_IMPLEMENTED",
    };
  }
}

export const executiveAgent = new ExecutiveAgent();
