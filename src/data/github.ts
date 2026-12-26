import { type Remote, RemoteError, type RemoteState, serialize, tableOf } from "./remote";
import type { Row } from "./schema";

export interface GitHubAccess {
  /** "owner/repository" */
  repo: string;
  token: string;
}

const BRANCH = "main";
const FOLDER = "data/";

interface Tree {
  tree: { path: string; type: string; sha: string }[];
  truncated: boolean;
}

/** Keeps the data as files in a private GitHub repository, one commit per save. */
export function gitHubRemote(
  { repo, token }: GitHubAccess,
  api = "https://api.github.com",
): Remote {
  async function call(path: string, init: RequestInit = {}, accept = "application/vnd.github+json") {
    let response: Response;
    try {
      response = await fetch(`${api}/repos/${repo}${path}`, {
        ...init,
        cache: "no-store",
        headers: {
          Accept: accept,
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
    } catch {
      throw new RemoteError("unreachable", "No connection to GitHub.");
    }
    return response;
  }

  async function fail(response: Response): Promise<never> {
    const message = await response
      .json()
      .then((body) => String(body.message))
      .catch(() => response.statusText);
    // A 403 can also mean "too many requests", which passes on its own.
    const limited =
      response.status === 429 ||
      response.headers.get("x-ratelimit-remaining") === "0" ||
      response.headers.has("retry-after") ||
      /rate limit/i.test(message);
    const denied = [401, 403, 404].includes(response.status) && !limited;
    throw new RemoteError(denied ? "signed-out" : "unreachable", message);
  }

  async function json<T>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
    const response = await call(path, { method, body: body ? JSON.stringify(body) : undefined });
    return response.ok ? response.json() : fail(response);
  }

  function state(revision: string, tree: Tree): RemoteState {
    if (tree.truncated) throw new RemoteError("unreachable", "The data repository is too large.");
    const hashes: Record<string, string> = {};
    for (const file of tree.tree) {
      const path = file.path.slice(FOLDER.length);
      if (file.type === "blob" && file.path.startsWith(FOLDER) && tableOf(path)) {
        hashes[path] = file.sha;
      }
    }
    return { revision, hashes };
  }

  async function currentRevision(): Promise<string> {
    const response = await call(`/git/ref/heads/${BRANCH}`);
    if (response.ok) return (await response.json()).object.sha;
    // 409 is a repository with no files yet. 404 is that too, or no access.
    if (response.status !== 409 && response.status !== 404) return fail(response);
    const content = btoa("# My 2027 Dashboard data\n\nSaved by the app. Keep this repository private.\n");
    const created = await call("/contents/README.md", {
      method: "PUT",
      body: JSON.stringify({ message: "Start the data repository", content }),
    });
    return created.ok ? (await created.json()).commit.sha : fail(created);
  }

  return {
    async head(known) {
      const revision = await currentRevision();
      if (revision === known) return null;
      return state(revision, await json<Tree>(`/git/trees/${revision}?recursive=1`));
    },

    async read(_path, hash) {
      const response = await call(`/git/blobs/${hash}`, {}, "application/vnd.github.raw+json");
      return response.ok ? ((await response.json()) as Row[]) : fail(response);
    },

    async write(before, files, summary) {
      const tree = await json<{ sha: string }>("/git/trees", {
        base_tree: before.revision,
        tree: Object.entries(files).map(([path, rows]) => ({
          path: FOLDER + path,
          mode: "100644",
          type: "blob",
          content: serialize(rows),
        })),
      });
      const commit = await json<{ sha: string }>("/git/commits", {
        message: summary,
        tree: tree.sha,
        parents: [before.revision],
      });
      const moved = await call(`/git/refs/heads/${BRANCH}`, {
        method: "PATCH",
        body: JSON.stringify({ sha: commit.sha, force: false }),
      });
      // 422: the branch moved on, so this save would have undone someone else's.
      if (moved.status === 422 || moved.status === 409) return null;
      if (!moved.ok) return fail(moved);
      return state(commit.sha, await json<Tree>(`/git/trees/${commit.sha}?recursive=1`));
    },
  };
}

export type AccessProblem = "token" | "repo" | "public" | "read-only" | "offline";

/** Checks a repository and key before the app relies on them. */
export async function checkAccess({ repo, token }: GitHubAccess): Promise<AccessProblem | null> {
  let response: Response;
  try {
    response = await fetch(`https://api.github.com/repos/${repo}`, {
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` },
    });
  } catch {
    return "offline";
  }
  if (response.status === 401) return "token";
  if (response.status === 403 || response.status === 404) return "repo";
  if (!response.ok) return "offline";
  const info = await response.json();
  // Personal data must never go into a repository other people can read.
  if (!info.private) return "public";
  return info.permissions?.push ? null : "read-only";
}
