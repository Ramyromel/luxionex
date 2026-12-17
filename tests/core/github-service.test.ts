import { describe, expect, it, vi } from "vitest";
import { GitHubServiceV2 } from "@/core/services/github/GitHubServiceV2";

describe("GitHubServiceV2", () => {
  it("returns a structured error for unknown actions", async () => {
    const service = new GitHubServiceV2();
    await expect(service.execute("unknown-action")).resolves.toEqual({
      success: false,
      error: "Unknown GitHub action.",
    });
  });

  it("keeps write operations disabled without invoking the GitHub API", async () => {
    vi.stubEnv("GITHUB_TOKEN", "test-token-that-must-not-be-used");
    const service = new GitHubServiceV2();
    await expect(service.execute("createIssue", {
      title: "valid",
      body: "description",
    })).resolves.toMatchObject({
      success: false,
      error: "GitHub mutations are disabled until signed approvals are integrated.",
    });
    vi.unstubAllEnvs();
  });

  it("fails closed when a GitHub read action has no token", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    const service = new GitHubServiceV2();
    await expect(service.execute("repo")).rejects.toThrow(
      "GITHUB_TOKEN is not configured."
    );
    vi.unstubAllEnvs();
  });
});
