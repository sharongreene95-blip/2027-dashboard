import { newId } from "@/lib/ids";
import { type LocalDb, type Pending, rowKey, type Synced, type Write } from "./local-db";
import { fileFor, type Files, type Remote, RemoteError, type RemoteState, tableOf } from "./remote";
import { BLANK, complete, type Draft, type Patch, type Row, TABLES, type TableName, type Tables } from "./schema";

/** `local`: syncing isn't set up. `waiting`: will retry. `signed-out`: the key stopped working. */
export type SyncState = "local" | "saved" | "syncing" | "waiting" | "signed-out";

export interface Snapshot {
  tables: { [T in TableName]: Tables[T][] };
  sync: SyncState;
  /** Rows with changes the server doesn't have yet. */
  unsent: number;
  /** Rows changed differently on two devices. The person picks a version. */
  conflicts: Pending[];
  /** False when the browser refused to save on this device. */
  storageOk: boolean;
}

type Fields = Record<string, unknown>;
type Located = { table: TableName; row: Row };

/** Compares values ignoring key order, which files don't promise to keep. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  ) ?? "undefined";
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

const pick = (source: Fields, fields: string[]): Fields =>
  Object.fromEntries(fields.map((f) => [f, source[f]]));

const WRITE_ATTEMPTS = 5;

/**
 * Everything the app shows comes from here. A change is applied and saved on the
 * device first, then sent. It leaves the pending list only once the server has it,
 * so a failed sync never loses anything.
 */
export class Store {
  private rows = emptyRows();
  private pending = new Map<string, Pending>();
  private synced: Synced = { revision: null, hashes: {} };
  private remote: Remote | null = null;
  private sync: SyncState = "local";
  private storageOk: boolean;
  private snapshot!: Snapshot;
  private listeners = new Set<() => void>();
  private writing: Promise<void> = Promise.resolve();
  private running: Promise<void> | null = null;
  private again = false;
  private closed = false;
  private onSaved: () => void = () => {};
  private onPending: () => void = () => {};

  constructor(private local: LocalDb | null) {
    this.storageOk = local !== null;
    this.publish(TABLES);
  }

  /**
   * `onSaved` runs after a change is saved on this device, to tell other tabs.
   * `onPending` runs when there is something new to send.
   */
  watch(hooks: { onSaved: () => void; onPending: () => void }) {
    this.onSaved = hooks.onSaved;
    this.onPending = hooks.onPending;
  }

  // Reading

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  find<T extends TableName>(table: T, id: string): Tables[T] | undefined {
    return this.rows.get(table)!.get(id) as Tables[T] | undefined;
  }

  private publish(tables: Iterable<TableName>) {
    const next = { ...this.snapshot?.tables } as Record<TableName, Row[]>;
    for (const t of tables) next[t] = [...this.rows.get(t)!.values()].filter((r) => !r.deleted);
    const pending = [...this.pending.values()];
    this.snapshot = {
      tables: next as Snapshot["tables"],
      sync: this.sync,
      unsent: pending.length,
      conflicts: pending.filter((p) => p.conflict),
      storageOk: this.storageOk,
    };
    this.listeners.forEach((l) => l());
  }

  private persist(change: Write) {
    const local = this.local;
    if (!local) return;
    this.writing = this.writing
      .then(() => local.write(change))
      .then(() => this.onSaved())
      .catch(() => {
        if (this.closed || !this.storageOk) return;
        this.storageOk = false;
        this.publish([]);
      });
  }

  /** Loads what this device has saved. Also used when another tab made a change. */
  async load(): Promise<void> {
    if (!this.local) return;
    // Wait for this tab's own writes, including any that start while waiting.
    let settled: Promise<void>;
    do {
      settled = this.writing;
      await settled;
    } while (settled !== this.writing);
    const before = this.writing;
    const saved = await this.local.load();
    if (this.closed) return;
    // An edit made during the read is newer than what was read.
    if (before !== this.writing) return this.load();
    this.rows = emptyRows();
    for (const { table, row } of saved.rows) this.rows.get(table)?.set(row.id, complete(table, row));
    this.pending = new Map(
      saved.pending.map((p) => [p.key, { ...p, server: p.server && complete(p.table, p.server) }]),
    );
    this.synced = saved.synced ?? { revision: null, hashes: {} };
    this.publish(TABLES);
  }

  // Changing

  /** Adds a row. If `id` already exists, updates it instead (and un-deletes it). */
  insert<T extends TableName>(
    table: T,
    values: Partial<Draft<T>>,
    id: string = newId(),
  ): Tables[T] {
    if (this.find(table, id)) {
      this.update(table, id, { ...values, deleted: false } as Patch<T>);
      return this.find(table, id)!;
    }
    const patch: Fields = { ...BLANK[table], ...values, deleted: false };
    const row = { ...patch, id, version: 0, created_at: new Date().toISOString() } as unknown as Row;
    this.apply(table, row, { key: rowKey(table, id), table, id, server: null, patch });
    return row as Tables[T];
  }

  update<T extends TableName>(table: T, id: string, patch: Patch<T>) {
    const row = this.find(table, id);
    if (!row) throw new Error(`No ${table} row ${id}`);
    const before = row as unknown as Fields;
    const changed = Object.keys(patch).filter((f) => !same(before[f], (patch as Fields)[f]));
    if (!changed.length) return;
    const key = rowKey(table, id);
    const entry = this.pending.get(key) ?? { key, table, id, server: row as Row, patch: {} };
    this.apply(table, { ...row, ...patch } as Row, {
      ...entry,
      patch: { ...entry.patch, ...pick(patch as Fields, changed) },
    });
  }

  /** Hides the row everywhere. It can be brought back with `deleted: false`. */
  remove(table: TableName, id: string) {
    this.update(table, id, { deleted: true });
  }

  private apply(table: TableName, row: Row, entry: Pending) {
    this.rows.get(table)!.set(row.id, row);
    this.pending.set(entry.key, entry);
    this.persist({ rows: [{ table, row }], pending: [entry] });
    this.publish([table]);
    this.onPending();
  }

  // Syncing

  connect(remote: Remote | null) {
    this.remote = remote;
    this.setSync(remote ? "waiting" : "local");
  }

  /** Fetches new changes, then sends waiting ones. Safe to call at any time. */
  syncNow = (): Promise<void> => {
    if (!this.remote) return Promise.resolve();
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.run(this.remote).finally(() => {
      this.running = null;
      if (this.again && !this.closed) {
        this.again = false;
        void this.syncNow();
      }
    });
    return this.running;
  };

  private async run(remote: Remote) {
    this.setSync("syncing");
    try {
      for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        await this.fetchChanges(remote);
        if (this.closed || (await this.send(remote))) return this.setSync("saved");
      }
      this.setSync("waiting");
    } catch (error) {
      const signedOut = error instanceof RemoteError && error.reason === "signed-out";
      this.setSync(signedOut ? "signed-out" : "waiting");
    }
  }

  private setSync(sync: SyncState) {
    if (this.closed || this.sync === sync) return;
    this.sync = sync;
    this.publish([]);
  }

  private async fetchChanges(remote: Remote) {
    const state = await remote.head(this.synced.revision);
    if (!state) return;
    const changed = Object.entries(state.hashes).filter(([p, h]) => this.synced.hashes[p] !== h);
    const files = await Promise.all(
      changed.map(async ([path, hash]) => ({
        table: tableOf(path)!,
        rows: await remote.read(path, hash),
      })),
    );
    if (this.closed) return;

    const rows: Located[] = [];
    const pending: Pending[] = [];
    const removePending: string[] = [];
    for (const file of files) {
      for (const saved of file.rows) {
        const theirs = complete(file.table, saved);
        const key = rowKey(file.table, theirs.id);
        const entry = this.pending.get(key);
        const known = entry ? entry.server : this.find(file.table, theirs.id);
        if (known && known.version >= theirs.version) continue;
        const next = entry && combine(entry, theirs);
        const row = next ? ({ ...theirs, ...next.patch } as Row) : theirs;
        this.rows.get(file.table)!.set(row.id, row);
        rows.push({ table: file.table, row });
        if (next) {
          this.pending.set(key, next);
          pending.push(next);
        } else if (entry) {
          this.pending.delete(key);
          removePending.push(key);
        }
      }
    }
    this.synced = state;
    this.persist({ rows, pending, removePending, synced: state });
    this.publish(new Set(files.map((f) => f.table)));
  }

  /** Returns false when another device saved first, so this one has to fetch again. */
  private async send(remote: Remote): Promise<boolean> {
    const sending = [...this.pending.values()].filter((p) => !p.conflict);
    if (!sending.length || !this.synced.revision) return true;

    const sent = new Map(
      sending.map((entry) => {
        const row = {
          ...this.find(entry.table, entry.id),
          version: (entry.server?.version ?? 0) + 1,
        } as Row;
        return [entry.key, { entry, row }];
      }),
    );
    const before: RemoteState = { ...this.synced, revision: this.synced.revision };
    const after = await remote.write(before, this.filesWith(sent), summarize(sending));
    if (!after) return false;
    if (this.closed) return true;

    const rows: Located[] = [];
    const pending: Pending[] = [];
    const removePending: string[] = [];
    for (const [key, { entry, row }] of sent) {
      const latest = this.pending.get(key) ?? entry;
      // Keep only edits made while the save was on its way.
      const left = Object.keys(latest.patch).filter((f) => !same(latest.patch[f], entry.patch[f]));
      const patch = pick(latest.patch, left);
      const now = { ...row, ...patch } as Row;
      this.rows.get(entry.table)!.set(entry.id, now);
      rows.push({ table: entry.table, row: now });
      if (left.length) {
        const next = { ...entry, server: row, patch };
        this.pending.set(key, next);
        pending.push(next);
      } else {
        this.pending.delete(key);
        removePending.push(key);
      }
    }
    this.synced = after;
    this.persist({ rows, pending, removePending, synced: after });
    this.publish(new Set(sending.map((p) => p.table)));
    if (pending.length) this.again = true;
    return true;
  }

  /** The full contents of every file that has a row being sent. */
  private filesWith(sent: Map<string, { entry: Pending; row: Row }>): Files {
    const files: Files = {};
    for (const { entry, row } of sent.values()) files[fileFor(entry.table, row)] = [];
    for (const [table, rows] of this.rows) {
      for (const row of rows.values()) {
        const key = rowKey(table, row.id);
        const waiting = this.pending.get(key);
        const saved = sent.get(key)?.row ?? (waiting ? waiting.server : row);
        if (saved) files[fileFor(table, saved)]?.push(saved);
      }
    }
    return files;
  }

  /** Settles a row that two devices changed differently. */
  resolveConflict(key: string, keep: "mine" | "theirs") {
    const entry = this.pending.get(key);
    if (!entry?.conflict || !entry.server) return;
    const clashing = entry.conflict;
    const left = Object.keys(entry.patch).filter((f) => keep === "mine" || !clashing.includes(f));
    const next: Pending = { ...entry, patch: pick(entry.patch, left), conflict: undefined };
    const row = { ...entry.server, ...next.patch } as Row;
    this.rows.get(entry.table)!.set(entry.id, row);
    if (left.length) this.pending.set(key, next);
    else this.pending.delete(key);
    this.persist({
      rows: [{ table: entry.table, row }],
      ...(left.length ? { pending: [next] } : { removePending: [key] }),
    });
    this.publish([entry.table]);
    this.onPending();
  }

  /** Stops the store. With `erase`, also removes all data and the key from this device. */
  async close(erase = false) {
    this.closed = true;
    await this.writing;
    if (erase) await this.local?.destroy();
  }
}

function emptyRows() {
  return new Map<TableName, Map<string, Row>>(TABLES.map((t) => [t, new Map()]));
}

/** Puts this device's changes on top of a newer server row. Null when nothing is left to send. */
function combine(entry: Pending, theirs: Row): Pending | null {
  const server = theirs as unknown as Fields;
  const base = (entry.server ?? { ...BLANK[entry.table], deleted: false }) as unknown as Fields;
  const mine = Object.keys(entry.patch).filter(
    (f) =>
      !same(entry.patch[f], server[f]) &&
      // On a row both devices created, a value left blank here isn't a choice.
      !(!entry.server && same(entry.patch[f], base[f])),
  );
  if (!mine.length) return null;
  const clashing = mine.filter((f) => !same(server[f], base[f]) || entry.conflict?.includes(f));
  return {
    ...entry,
    server: theirs,
    patch: pick(entry.patch, mine),
    conflict: clashing.length ? clashing : undefined,
  };
}

function summarize(sending: Pending[]): string {
  const tables = [...new Set(sending.map((p) => p.table.replace("_", " ")))];
  return `Update ${tables.join(", ")}`;
}
