import { createHash } from "node:crypto";
import type { BrowserContext, Route } from "@playwright/test";

const sha = (text: string) => createHash("sha1").update(text).digest("hex");

/** The few GitHub endpoints the app uses, for one private repository, in memory. */
export class FakeGitHub {
  readonly repo = "someone/my-data";
  readonly token = "test-key";
  isPrivate = true;
  online = true;
  head: string | null = null;
  commits = new Map<string, { tree: string; parent: string | null }>();
  trees = new Map<string, Record<string, string>>();
  blobs = new Map<string, string>();

  async attach(context: BrowserContext) {
    await context.route("https://api.github.com/**", (route) => this.handle(route));
  }

  /** The saved rows of a table, as a person would find them in the repository. */
  rows(table: string): Record<string, unknown>[] {
    const files = this.head ? this.trees.get(this.commits.get(this.head)!.tree)! : {};
    return Object.entries(files)
      .filter(([path]) => path.startsWith(`data/${table}`))
      .flatMap(([, blob]) => JSON.parse(this.blobs.get(blob)!));
  }

  private blob(text: string) {
    this.blobs.set(sha(text), text);
    return sha(text);
  }
  private tree(files: Record<string, string>) {
    const id = sha(JSON.stringify(files));
    this.trees.set(id, files);
    return id;
  }
  private commit(tree: string, parent: string | null) {
    const id = sha(tree + parent + this.commits.size);
    this.commits.set(id, { tree, parent });
    return id;
  }

  private async handle(route: Route) {
    if (!this.online) return route.abort("internetdisconnected");
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const reply = (status: number, body: unknown = {}) =>
      route.fulfill({ status, headers, json: body as object });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.headers().authorization !== `Bearer ${this.token}`) return reply(401, { message: "Bad credentials" });
    const url = new URL(request.url());
    const path = url.pathname.replace(`/repos/${this.repo}`, "");
    if (path === url.pathname) return reply(404, { message: "Not Found" });
    const body = request.postDataJSON();

    if (path === "") return reply(200, { private: this.isPrivate, permissions: { push: true } });
    if (path === "/contents/README.md") {
      this.head = this.commit(this.tree({ "README.md": this.blob("readme") }), null);
      return reply(201, { commit: { sha: this.head } });
    }
    if (!this.head) return reply(409, { message: "Git Repository is empty." });
    if (path === "/git/ref/heads/main") return reply(200, { object: { sha: this.head } });
    if (path === "/git/trees") {
      const files = { ...this.trees.get(this.commits.get(body.base_tree)!.tree)! };
      for (const f of body.tree) files[f.path] = this.blob(f.content);
      return reply(201, { sha: this.tree(files) });
    }
    if (path.startsWith("/git/trees/")) {
      const files = this.trees.get(this.commits.get(path.split("/")[3])!.tree)!;
      const tree = Object.entries(files).map(([p, s]) => ({ path: p, sha: s, type: "blob" }));
      return reply(200, { tree, truncated: false });
    }
    if (path.startsWith("/git/blobs/")) {
      return route.fulfill({ status: 200, headers, body: this.blobs.get(path.split("/")[3]) });
    }
    if (path === "/git/commits") return reply(201, { sha: this.commit(body.tree, body.parents[0]) });
    if (path === "/git/refs/heads/main") {
      if (this.commits.get(body.sha)!.parent !== this.head) {
        return reply(422, { message: "Update is not a fast forward" });
      }
      this.head = body.sha;
      return reply(200, { object: { sha: this.head } });
    }
    return reply(404, { message: "Not Found" });
  }
}
