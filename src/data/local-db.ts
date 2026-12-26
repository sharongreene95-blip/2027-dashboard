import { type Sealed, seal, unseal, type Vault } from "./vault";
import type { Row, TableName } from "./schema";

/** Changes made on this device that the server doesn't have yet, for one row. */
export interface Pending {
  key: string;
  table: TableName;
  id: string;
  /** The server's latest row, or null if it has never seen this one. */
  server: Row | null;
  /** The fields this device changed, with their new values. */
  patch: Record<string, unknown>;
  /** Fields another device changed too. Not sent until the person chooses. */
  conflict?: string[];
}

export interface Synced {
  revision: string | null;
  hashes: Record<string, string>;
}

export interface Write {
  rows?: { table: TableName; row: Row }[];
  pending?: Pending[];
  removePending?: string[];
  synced?: Synced;
}

export interface LocalDb {
  load(): Promise<{
    rows: { table: TableName; row: Row }[];
    pending: Pending[];
    synced: Synced | undefined;
  }>;
  write(change: Write): Promise<void>;
  /** Small settings, such as the GitHub key. */
  getSetting<T>(name: string): Promise<T | undefined>;
  setSetting(name: string, value: unknown): Promise<void>;
  destroy(): Promise<void>;
}

export const rowKey = (table: TableName, id: string) => `${table}:${id}`;

const promise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const STORES = ["rows", "pending", "meta"];

/** This browser's storage. Only the vault is readable without the login code. */
export interface Device {
  getVault(): Promise<Vault | undefined>;
  setVault(vault: Vault): Promise<void>;
  unlock(key: CryptoKey): LocalDb;
}

export async function openDevice(name = "dashboard"): Promise<Device> {
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => {
    for (const store of STORES) open.result.createObjectStore(store);
  };
  const db = await promise(open);
  // Lets another tab delete the database.
  db.onversionchange = () => db.close();

  const get = <T>(store: string, key: string) =>
    promise<T | undefined>(db.transaction(store).objectStore(store).get(key));

  function change(run: (store: (name: string) => IDBObjectStore) => void) {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORES, "readwrite");
      run((store) => tx.objectStore(store));
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  return {
    getVault: () => get<Vault>("meta", "vault"),
    setVault: (vault) => change((store) => store("meta").put(vault, "vault")),
    unlock: (key) => encryptedDb(db, name, key, get, change),
  };
}

function encryptedDb(
  db: IDBDatabase,
  name: string,
  key: CryptoKey,
  get: <T>(store: string, key: string) => Promise<T | undefined>,
  change: (run: (store: (name: string) => IDBObjectStore) => void) => Promise<void>,
): LocalDb {
  const open = async <T>(sealed: Sealed | undefined) =>
    sealed ? await unseal<T>(key, sealed) : undefined;
  const sealAll = <T>(items: T[] | undefined, keyOf: (item: T) => string) =>
    Promise.all((items ?? []).map(async (i) => [keyOf(i), await seal(key, i)] as const));

  return {
    async load() {
      const tx = db.transaction(STORES);
      const [rows, pending, synced] = await Promise.all([
        promise<Sealed[]>(tx.objectStore("rows").getAll()),
        promise<Sealed[]>(tx.objectStore("pending").getAll()),
        promise<Sealed | undefined>(tx.objectStore("meta").get("synced")),
      ]);
      return {
        rows: await Promise.all(rows.map((r) => unseal<{ table: TableName; row: Row }>(key, r))),
        pending: await Promise.all(pending.map((p) => unseal<Pending>(key, p))),
        synced: await open<Synced>(synced),
      };
    },
    async write(update) {
      // Encrypt first: a database transaction can't wait for it.
      const [rows, pending, synced] = await Promise.all([
        sealAll(update.rows, (r) => rowKey(r.table, r.row.id)),
        sealAll(update.pending, (p) => p.key),
        update.synced && seal(key, update.synced),
      ]);
      await change((store) => {
        for (const [id, value] of rows) store("rows").put(value, id);
        for (const [id, value] of pending) store("pending").put(value, id);
        for (const id of update.removePending ?? []) store("pending").delete(id);
        if (synced) store("meta").put(synced, "synced");
      });
    },
    getSetting: async (setting) => open(await get<Sealed>("meta", `setting:${setting}`)),
    async setSetting(setting, value) {
      const sealed = await seal(key, value);
      await change((store) => store("meta").put(sealed, `setting:${setting}`));
    },
    async destroy() {
      db.close();
      await eraseDevice(name);
    },
  };
}

/** Removes everything this app saved in this browser. */
export async function eraseDevice(name = "dashboard") {
  await promise(indexedDB.deleteDatabase(name));
}
