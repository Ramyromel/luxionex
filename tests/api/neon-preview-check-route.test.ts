import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));

vi.mock("@/core/governance/NeonClient", () => ({
  createNeonSqlClient: () => ({ query }),
}));

import { GET } from "@/app/api/internal/neon-preview-check/route";

const TOKEN = "neon-preview-probe-test-token-".repeat(2);
const AUTH = `Bearer ${TOKEN}`;

const passingRow = {
  current_user: "luxionex_preview_login",
  current_database: "neondb",
  current_schema: "public",
  app_role_member: true,
  public_create: false,
  actors_select: true,
  direct_write_privileges: false,
  governed_functions_executable: true,
};

function request(authorization?: string) {
  return new Request("http://localhost/api/internal/neon-preview-check", {
    method: "GET",
    headers: authorization ? { authorization } : {},
  });
}

describe("GET /api/internal/neon-preview-check", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "fix/governance-ledger-hardening");
    vi.stubEnv("LUXIONEX_PROBE_BRANCH", "fix/governance-ledger-hardening");
    vi.stubEnv("LUXIONEX_DB_PROBE_TOKEN", TOKEN);
    vi.stubEnv("DATABASE_URL", "postgresql://preview.invalid/neondb");
    query.mockReset();
    query.mockResolvedValue([passingRow]);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("is hidden outside the exact Preview branch and does not query Neon", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const response = await GET(request(AUTH));
    expect(response.status).toBe(404);
    expect(query).not.toHaveBeenCalled();
  });

  it("is hidden when the allowed Preview branch is not configured", async () => {
    vi.stubEnv("LUXIONEX_PROBE_BRANCH", "");
    const response = await GET(request(AUTH));
    expect(response.status).toBe(404);
    expect(query).not.toHaveBeenCalled();
  });

  it("is hidden on a different Preview branch", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "main");
    const response = await GET(request(AUTH));
    expect(response.status).toBe(404);
    expect(query).not.toHaveBeenCalled();
  });

  it("fails closed when the token is missing or too short", async () => {
    vi.stubEnv("LUXIONEX_DB_PROBE_TOKEN", "short");
    const response = await GET(request(AUTH));
    expect(response.status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("fails closed when DATABASE_URL is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const response = await GET(request(AUTH));
    expect(response.status).toBe(503);
    expect(query).not.toHaveBeenCalled();
  });

  it("ignores Vercel-injected and custom OIDC headers", async () => {
    const req = new Request("http://localhost/api/internal/neon-preview-check", {
      headers: {
        "x-vercel-oidc-token": "a.b.c",
        "x-luxionex-oidc-token": "a.b.c",
      },
    });
    expect((await GET(req)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects missing and invalid bearer credentials before querying Neon", async () => {
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("Bearer incorrect-token"))).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("returns verified only when every expected database privilege check passes", async () => {
    const response = await GET(request(AUTH));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    await expect(response.json()).resolves.toMatchObject({
      connected: true,
      verified: true,
      environment: "preview",
      branch: "fix/governance-ledger-hardening",
      checks: {
        expectedDatabase: true,
        expectedRole: true,
        expectedSchema: true,
        inheritedAppRole: true,
        noPublicCreate: true,
        readAccess: true,
        noDirectWrites: true,
        governedFunctions: true,
      },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("returns 503 and verified=false when any privilege or identity check fails", async () => {
    query.mockResolvedValue([{ ...passingRow, direct_write_privileges: true }]);
    const response = await GET(request(AUTH));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      connected: true,
      verified: false,
      checks: { noDirectWrites: false },
    });
  });

  it("fails closed when the database returns no rows", async () => {
    query.mockResolvedValue([]);
    const response = await GET(request(AUTH));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "Database probe returned no result.",
    });
  });

  it("does not expose database errors, connection details, or credentials", async () => {
    query.mockRejectedValue(new Error("postgresql://secret-user:secret-password@db.invalid"));
    const response = await GET(request(AUTH));
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).toBe(
      JSON.stringify({ error: "Preview database connection or privilege verification failed." })
    );
    expect(body).not.toContain("secret-password");
    expect(body).not.toContain("db.invalid");
  });
});
