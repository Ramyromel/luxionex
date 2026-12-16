export type AgentExecutionResult = {
  ok: false;
  executed: false;
  error: "EXECUTION_NOT_IMPLEMENTED";
};

/**
 * Deliberately fail-closed. No production connector is reachable from this API
 * until the governance and approval path is integrated and independently tested.
 */
export async function notImplementedExecutor(): Promise<AgentExecutionResult> {
  return {
    ok: false,
    executed: false,
    error: "EXECUTION_NOT_IMPLEMENTED",
  };
}
