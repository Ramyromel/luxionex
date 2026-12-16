import "server-only";
import { GovernanceCoordinator } from "@/core/governance/GovernanceCoordinator";
import {
  NeonGovernanceStore,
  type NeonSqlClient,
} from "@/core/governance/NeonGovernanceStore";

/**
 * Inject the official Neon serverless driver's query interface here after the
 * Vercel Marketplace database integration and server-side credentials exist.
 * This factory deliberately does not create credentials or fall back to memory.
 */
export function createNeonGovernanceCoordinator(
  sql: NeonSqlClient
): GovernanceCoordinator {
  return new GovernanceCoordinator(new NeonGovernanceStore(sql));
}
