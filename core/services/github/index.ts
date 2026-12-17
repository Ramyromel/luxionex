import type { Service } from "@/core/interfaces/service";
import { githubServiceV2 } from "./GitHubServiceV2";

/**
 * Compatibility adapter for the legacy import path.
 * All validation and credential handling is delegated to GitHubServiceV2.
 */
export class GitHubService implements Service {
  readonly name = "github";

  execute(action: string, payload?: unknown): Promise<unknown> {
    return githubServiceV2.execute(action, payload);
  }
}

export const githubService = new GitHubService();
