import "server-only";
import { neon } from "@neondatabase/serverless";
import { GovernanceCoordinator } from "@/core/governance/GovernanceCoordinator";
import {
  NeonGovernanceStore,
  type NeonSqlClient,
} from "@/core/governance/NeonGovernanceStore";

const MAX_QUERY_TEXT_LENGTH = 32_000;
const MAX_QUERY_PARAMS = 64;

export function createNeonSqlClient(
  connectionString = process.env.DATABASE_URL
): NeonSqlClient {
  if (!connectionString) throw new Error("DATABASE_URL_NOT_CONFIGURED");
  if (!connectionString.startsWith("postgresql://") && !connectionString.startsWith("postgres://")) {
    throw new Error("DATABASE_URL_INVALID");
  }

  const driver = neon(connectionString);
  return {
    async query<T extends Record<string, unknown> = Record<string, unknown>>(
      queryText: string,
      params: unknown[] = []
    ): Promise<T[]> {
      if (
        typeof queryText !== "string" ||
        queryText.length === 0 ||
        queryText.length > MAX_QUERY_TEXT_LENGTH ||
        !Array.isArray(params) ||
        params.length > MAX_QUERY_PARAMS
      ) {
        throw new Error("DATABASE_QUERY_LIMIT_EXCEEDED");
      }
      const rows = await driver.query(queryText, params);
      return rows as T[];
    },
  };
}

export function createNeonGovernanceCoordinator(): GovernanceCoordinator {
  return new GovernanceCoordinator(
    new NeonGovernanceStore(createNeonSqlClient())
  );
}
