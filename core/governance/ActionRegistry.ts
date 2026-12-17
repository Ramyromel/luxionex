/** Canonical allowlist for connector capabilities and API exposure. */
export type ActionExecutionMode = "read_only" | "mutating";

export type ActionDefinition = Readonly<{
  id: string;
  connector: string;
  action: string;
  enabled: boolean;
  apiExposed: boolean;
  executionMode: ActionExecutionMode;
  requiresIdentity: boolean;
  requiresApproval: boolean;
  requiresDurableEvidence: boolean;
}>;

const definitions = [
  { id: "github.repo", connector: "github", action: "repo", enabled: true, apiExposed: true, executionMode: "read_only", requiresIdentity: false, requiresApproval: false, requiresDurableEvidence: false },
  { id: "github.issues", connector: "github", action: "issues", enabled: true, apiExposed: false, executionMode: "read_only", requiresIdentity: false, requiresApproval: false, requiresDurableEvidence: false },
  { id: "github.createIssue", connector: "github", action: "createIssue", enabled: true, apiExposed: false, executionMode: "mutating", requiresIdentity: true, requiresApproval: true, requiresDurableEvidence: true },
  { id: "openai.models", connector: "openai", action: "models", enabled: true, apiExposed: false, executionMode: "read_only", requiresIdentity: false, requiresApproval: false, requiresDurableEvidence: false },
  { id: "openai.chat", connector: "openai", action: "chat", enabled: true, apiExposed: false, executionMode: "read_only", requiresIdentity: false, requiresApproval: false, requiresDurableEvidence: false },
  { id: "binance.ticker", connector: "binance", action: "ticker", enabled: false, apiExposed: false, executionMode: "read_only", requiresIdentity: false, requiresApproval: false, requiresDurableEvidence: false },
] as const satisfies readonly ActionDefinition[];

export const ACTION_REGISTRY: readonly ActionDefinition[] = Object.freeze(
  definitions.map((definition) => Object.freeze({ ...definition }))
);

export function getActionDefinition(connector: string, action: string): ActionDefinition | undefined {
  return ACTION_REGISTRY.find((entry) => entry.connector === connector && entry.action === action);
}

export function getApiActionDefinition(operation: string): ActionDefinition | undefined {
  return ACTION_REGISTRY.find((entry) => entry.id === operation && entry.apiExposed);
}
