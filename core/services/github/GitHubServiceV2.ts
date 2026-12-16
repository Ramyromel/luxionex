import { Octokit } from "@octokit/rest";
import type { Service } from "@/core/interfaces/service";

type CreateIssuePayload = {
  title: string;
  body?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class GitHubServiceV2 implements Service {
  public readonly name = "github";

  private client?: Octokit;

  private getClient(): Octokit {
    if (this.client) return this.client;

    const token = process.env.GITHUB_TOKEN;
    if (!token) {
      throw new Error("GITHUB_TOKEN is not configured.");
    }

    this.client = new Octokit({ auth: token });
    return this.client;
  }

  async execute(action: string, payload?: unknown): Promise<unknown> {
    switch (action) {
      case "repo":
        return this.getRepository();
      case "issues":
        return this.listIssues();
      case "createIssue":
        return this.createIssue(payload);
      default:
        return {
          success: false,
          error: `Unknown GitHub action: ${action}`,
        };
    }
  }

  private owner(): string {
    const owner = process.env.GITHUB_OWNER;
    if (!owner || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner)) {
      throw new Error("GITHUB_OWNER is missing or invalid.");
    }
    return owner;
  }

  private repo(): string {
    const repo = process.env.GITHUB_REPO;
    if (!repo || repo.length > 100 || !/^[A-Za-z0-9._-]+$/.test(repo) || repo === "." || repo === "..") {
      throw new Error("GITHUB_REPO is missing or invalid.");
    }
    return repo;
  }

  private async getRepository() {
    const response = await this.getClient().repos.get({
      owner: this.owner(),
      repo: this.repo(),
    });
    return response.data;
  }

  private async listIssues() {
    const response = await this.getClient().issues.listForRepo({
      owner: this.owner(),
      repo: this.repo(),
      per_page: 50,
    });
    return response.data;
  }

  private async createIssue(payload?: unknown) {
    if (!isRecord(payload)) {
      return { success: false, error: "Invalid payload" };
    }

    const title = payload.title;
    const body = payload.body;
    if (
      typeof title !== "string" ||
      title.trim().length === 0 ||
      title.trim().length > 256 ||
      (body !== undefined &&
        (typeof body !== "string" || body.length > 10000))
    ) {
      return { success: false, error: "Invalid issue title or body" };
    }

    const response = await this.getClient().issues.create({
      owner: this.owner(),
      repo: this.repo(),
      title: title.trim(),
      ...(typeof body === "string" ? { body } : {}),
    });
    return response.data;
  }
}

export const githubServiceV2 = new GitHubServiceV2();
