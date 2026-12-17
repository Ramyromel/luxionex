// Keep the legacy import path bound to the hardened service implementation.
// This prevents older callers from reaching a separate, mutation-capable client.
export {
  GitHubServiceV2 as GitHubService,
  githubServiceV2 as githubService,
} from "@/core/services/github/GitHubServiceV2";
