import "server-only";
import { neon } from "@neondatabase/serverless";
import { GovernanceCoordinator } from "@/core/governance/GovernanceCoordinator";
import {
  NeonGovernanceStore,
  type NeonSqlClient,
} from "@/core/governance/NeonGovernanceStore";

let coordinator: GovernanceCoordinator | undefined;

/**
 * Lazily creates the server-side Neon-backed coordinator.
 * Missing configuration is a hard failure; no in-memory fallback is permitted.
 */
export function getGovernanceCoordinator(): GovernanceCoordinator {
  if (coordinator) return coordinator;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("GOVERNANCE_STORAGE_UNAVAILABLE");
  }

  const sql = neon(connectionString);
  const client: NeonSqlClient = {
    query: async <T extends Record<string, unknown>>(
      statement: string,
      params: unknown[] = []
    ): Promise<T[]> => {
      const rows = await sql.query(statement, params);
      return rows as T[];
    },
  };

  coordinator = new GovernanceCoordinator(new NeonGovernanceStore(client));
  return coordinator;
}
