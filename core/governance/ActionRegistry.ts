/**
 * Canonical action contract.
 *
 * This registry is the sole capability inventory. API exposure is a strict
 * subset; runtime policy must not invent actions outside this registry.
 * Mutating execution remains globally disabled until identity, approval,
 * and durable evidence adapters are implemented and verified end-to-end.
 */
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
  controlIds: readonly string[];
}>;

const definitions = [
  {
    id: "github.repo",
    connector: "github",
    action: "repo",
    enabled: true,
    apiExposed: true,
    executionMode: "read_only",
    requiresIdentity: false,
    requiresApproval: false,
    requiresDurableEvidence: false,
    controlIds: ["LUX-CTRL-ACT-001"],
  },
  {
    id: "github.issues",
    connector: "github",
    action: "issues",
    enabled: true,
    apiExposed: false,
    executionMode: "read_only",
    requiresIdentity: false,
    requiresApproval: false,
    requiresDurableEvidence: false,
    controlIds: ["LUX-CTRL-ACT-002"],
  },
  {
    id: "openai.models",
    connector: "openai",
    action: "models",
    enabled: true,
    apiExposed: false,
    executionMode: "read_only",
    requiresIdentity: false,
    requiresApproval: false,
    requiresDurableEvidence: false,
    controlIds: ["LUX-CTRL-ACT-003"],
  },
  {
    id: "openai.chat",
    connector: "openai",
    action: "chat",
    enabled: true,
    apiExposed: false,
    executionMode: "read_only",
    requiresIdentity: false,
    requiresApproval: false,
    requiresDurableEvidence: false,
    controlIds: ["LUX-CTRL-ACT-004"],
  },
  {
    id: "github.createIssue",
    connector: "github",
    action: "createIssue",
    enabled: true,
    apiExposed: false,
    executionMode: "mutating",
    requiresIdentity: true,
    requiresApproval: true,
    requiresDurableEvidence: true,
    controlIds: ["LUX-CTRL-MUT-001", "LUX-CTRL-IDN-001", "LUX-CTRL-APR-001", "LUX-CTRL-EVD-001", "LUX-CTRL-EXE-001"],
  },
  {
    id: "binance.ticker",
    connector: "binance",
    action: "ticker",
    enabled: false,
    apiExposed: false,
    executionMode: "read_only",
    requiresIdentity: false,
    requiresApproval: false,
    requiresDurableEvidence: false,
    controlIds: ["LUX-CTRL-ACT-005"],
  },
] as const satisfies readonly ActionDefinition[];

export const ACTION_REGISTRY: readonly ActionDefinition[] = Object.freeze(
  definitions.map((definition) => Object.freeze({
    ...definition,
    controlIds: Object.freeze([...definition.controlIds]),
  }))
);

export function getActionDefinition(
  connector: string,
  action: string
): ActionDefinition | undefined {
  return ACTION_REGISTRY.find(
    (entry) => entry.connector === connector && entry.action === action
  );
}

export function getApiActionDefinition(
  operation: string
): ActionDefinition | undefined {
  return ACTION_REGISTRY.find(
    (entry) => entry.id === operation && entry.apiExposed
  );
}
