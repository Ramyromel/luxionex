import "server-only";
import { Octokit } from "@octokit/rest";
import type { Service } from "@/core/interfaces/service";

export class GitHubServiceV2 implements Service {
  public readonly name = "github";
  private client?: Octokit;

  private getClient(): Octokit {
    if (this.client) return this.client;
    const token = process.env.GITHUB_TOKEN;
    if (!token) throw new Error("GITHUB_TOKEN is not configured.");
    this.client = new Octokit({ auth: token, request: { timeout: 10000 } });
    return this.client;
  }

  async execute(action: string, payload?: unknown): Promise<unknown> {
    // Defense in depth: this service itself refuses mutations, even if a caller
    // accidentally bypasses Router/ConnectorManager.
    void payload;
    switch (action) {
      case "repo": return this.getRepository();
      case "issues": return this.listIssues();
      case "createIssue":
        return { success: false, error: "GitHub mutations are disabled until identity, approval, and durable evidence are integrated." };
      default:
        return { success: false, error: "Unknown GitHub action." };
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
    const response = await this.getClient().repos.get({ owner: this.owner(), repo: this.repo() });
    const repo = response.data;
    return {
      id: repo.id,
      full_name: repo.full_name,
      private: repo.private,
      html_url: repo.html_url,
      description: repo.description,
      default_branch: repo.default_branch,
      visibility: repo.visibility,
      archived: repo.archived,
    };
  }

  private async listIssues() {
    const response = await this.getClient().issues.listForRepo({
      owner: this.owner(),
      repo: this.repo(),
      per_page: 50,
    });
    return response.data.map((issue) => ({
      number: issue.number,
      title: issue.title,
      state: issue.state,
      html_url: issue.html_url,
      created_at: issue.created_at,
      updated_at: issue.updated_at,
    }));
  }
}

export const githubServiceV2 = new GitHubServiceV2();
