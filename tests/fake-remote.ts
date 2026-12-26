import type { Files, Remote, RemoteState } from "@/data/remote";
import { RemoteError, serialize } from "@/data/remote";
import type { Row } from "@/data/schema";

/** An in-memory server that behaves like the GitHub one. */
export class FakeRemote implements Remote {
  files: Files = {};
  revision = 1;
  online = true;
  /** Runs just before a save lands, to simulate another device getting in first. */
  beforeWrite: (() => void | Promise<void>) | null = null;
  writes = 0;

  private state(): RemoteState {
    const hashes = Object.fromEntries(
      Object.entries(this.files).map(([p, rows]) => [p, serialize(rows)]),
    );
    return { revision: String(this.revision), hashes };
  }
  private check() {
    if (!this.online) throw new RemoteError("unreachable", "offline");
  }
  async head(known: string | null) {
    this.check();
    return known === String(this.revision) ? null : this.state();
  }
  async read(path: string, hash: string) {
    this.check();
    return JSON.parse(hash) as Row[];
  }
  async write(before: RemoteState, files: Files) {
    this.check();
    const hook = this.beforeWrite;
    this.beforeWrite = null;
    await hook?.();
    this.check();
    if (before.revision !== String(this.revision)) return null;
    Object.assign(this.files, JSON.parse(JSON.stringify(files)));
    this.revision++;
    this.writes++;
    return this.state();
  }
  all<T extends Row>(table: string): T[] {
    return Object.entries(this.files)
      .filter(([p]) => p.startsWith(table))
      .flatMap(([, rows]) => rows) as T[];
  }
}
