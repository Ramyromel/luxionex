import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubServiceV2 } from "@/core/services/github/GitHubServiceV2";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GitHubServiceV2", () => {
  it("returns a structured error for unknown actions", async () => {
    const service = new GitHubServiceV2();

    await expect(service.execute("unknown-action")).resolves.toEqual({
      success: false,
      error: "Unknown GitHub action: unknown-action",
    });
  });

  it("rejects invalid create-issue payloads without initializing Octokit", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");

    const service = new GitHubServiceV2();

    await expect(service.execute("createIssue", null)).resolves.toEqual({
      success: false,
      error: "Invalid payload",
    });
  });

  it("fails closed when a GitHub API action has no token", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");

    const service = new GitHubServiceV2();

    await expect(service.execute("repo")).rejects.toThrow(
      "GITHUB_TOKEN is not configured."
    );
  });
});
