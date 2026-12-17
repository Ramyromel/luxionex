import "server-only";
import { isAuthorizedBearer } from "@/core/security/api-auth";
import { createNeonSqlClient } from "@/core/governance/NeonClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPECTED_BRANCH = "fix/governance-portal-conflicts";
const MIN_TOKEN_LENGTH = 32;

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Vary": "Authorization",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(req: Request) {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== EXPECTED_BRANCH
  ) {
    return json({ error: "Not found." }, 404);
  }

  const probeToken = process.env.LUXIONEX_DB_PROBE_TOKEN ?? "";
  if (probeToken.length < MIN_TOKEN_LENGTH || !process.env.DATABASE_URL) {
    return json({ error: "Preview database probe is not configured." }, 503);
  }
  if (!isAuthorizedBearer(req.headers.get("authorization"), probeToken)) {
    return json({ error: "Unauthorized." }, 401);
  }

  try {
    const db = createNeonSqlClient();
    type ProbeRow = {
      current_user: string;
      current_database: string;
      current_schema: string;
      app_role_member: boolean;
      public_create: boolean;
      actors_select: boolean;
      direct_write_privileges: boolean;
      governed_functions_executable: boolean;
    };

    const rows = await db.query<ProbeRow>(`
      SELECT
        current_user AS current_user,
        current_database() AS current_database,
        current_schema() AS current_schema,
        pg_has_role(current_user, 'luxionex_app', 'MEMBER') AS app_role_member,
        has_schema_privilege(current_user, 'public', 'CREATE') AS public_create,
        has_table_privilege(current_user, 'public.governance_actors', 'SELECT') AS actors_select,
        (
          has_table_privilege(current_user, 'public.governance_actors', 'INSERT') OR
          has_table_privilege(current_user, 'public.governance_actors', 'UPDATE') OR
          has_table_privilege(current_user, 'public.governance_actors', 'DELETE') OR
          has_table_privilege(current_user, 'public.governance_approvals', 'INSERT') OR
          has_table_privilege(current_user, 'public.governance_approvals', 'UPDATE') OR
          has_table_privilege(current_user, 'public.governance_approvals', 'DELETE') OR
          has_table_privilege(current_user, 'public.governance_evidence', 'INSERT') OR
          has_table_privilege(current_user, 'public.governance_evidence', 'UPDATE') OR
          has_table_privilege(current_user, 'public.governance_evidence', 'DELETE') OR
          has_table_privilege(current_user, 'public.governance_evidence_head', 'UPDATE')
        ) AS direct_write_privileges,
        (
          SELECT count(*) = 2 AND bool_and(has_function_privilege(current_user, p.oid, 'EXECUTE'))
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'public'
            AND p.proname IN ('append_governance_evidence', 'prepare_governed_execution')
        ) AS governed_functions_executable
    `);

    const row = rows[0];
    if (!row) return json({ error: "Database probe returned no result." }, 503);

    const checks = {
      expectedDatabase: row.current_database === "neondb",
      expectedRole: row.current_user === "luxionex_preview_login",
      expectedSchema: row.current_schema === "public",
      inheritedAppRole: row.app_role_member === true,
      noPublicCreate: row.public_create === false,
      readAccess: row.actors_select === true,
      noDirectWrites: row.direct_write_privileges === false,
      governedFunctions: row.governed_functions_executable === true,
    };
    const passed = Object.values(checks).every(Boolean);

    return json({
      connected: true,
      verified: passed,
      environment: "preview",
      branch: EXPECTED_BRANCH,
      checks,
    }, passed ? 200 : 503);
  } catch {
    return json({ error: "Preview database connection or privilege verification failed." }, 503);
  }
}
