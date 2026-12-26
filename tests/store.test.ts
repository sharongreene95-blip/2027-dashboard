import { beforeEach, describe, expect, it } from "vitest";
import { saveDailyLog } from "@/data/actions";
import { exportBackup, importBackup } from "@/data/backup";
import type { LocalDb, Pending, Synced, Write } from "@/data/local-db";
import { rowKey } from "@/data/local-db";
import type { DailyLog, PlannerEvent, Row, TableName } from "@/data/schema";
import { Store } from "@/data/store";
import { FakeRemote } from "./fake-remote";

function memoryDb(): LocalDb {
  const rows = new Map<string, { table: TableName; row: Row }>();
  const pending = new Map<string, Pending>();
  let synced: Synced | undefined;
  return {
    load: async () => structuredClone({ rows: [...rows.values()], pending: [...pending.values()], synced }),
    write: async (c: Write) => {
      c.rows?.forEach((r) => rows.set(rowKey(r.table, r.row.id), structuredClone(r)));
      c.pending?.forEach((p) => pending.set(p.key, structuredClone(p)));
      c.removePending?.forEach((k) => pending.delete(k));
      synced = c.synced ?? synced;
    },
    getSetting: async () => undefined,
    setSetting: async () => {},
    destroy: async () => {},
  };
}

let remote: FakeRemote;
function device(db: LocalDb | null = memoryDb()) {
  const store = new Store(db);
  store.connect(remote);
  return store;
}
const event = { title: "Dentist", date: "2027-01-05", start_min: 540, duration_min: 60 };
const titles = (s: Store) => s.getSnapshot().tables.events.map((e) => e.title);

beforeEach(() => {
  remote = new FakeRemote();
});

describe("syncing two devices", () => {
  it("carries a new event from one to the other", async () => {
    const [phone, laptop] = [device(), device()];
    phone.insert("events", event);
    await phone.syncNow();
    await laptop.syncNow();
    expect(titles(laptop)).toEqual(["Dentist"]);
    expect(phone.getSnapshot()).toMatchObject({ sync: "saved", unsent: 0 });
  });

  it("merges edits to different details", async () => {
    const [phone, laptop] = [device(), device()];
    const { id } = phone.insert("events", event);
    await phone.syncNow();
    await laptop.syncNow();
    phone.update("events", id, { title: "Dentist, Dr. Lee" });
    laptop.update("events", id, { start_min: 600 });
    await phone.syncNow();
    await laptop.syncNow();
    await phone.syncNow();
    for (const s of [phone, laptop]) {
      expect(s.find("events", id)).toMatchObject({ title: "Dentist, Dr. Lee", start_min: 600 });
      expect(s.getSnapshot().conflicts).toEqual([]);
    }
  });

  it.each(["mine", "theirs"] as const)("asks when both changed the same detail (%s)", async (keep) => {
    const [phone, laptop] = [device(), device()];
    const { id } = phone.insert("events", event);
    await phone.syncNow();
    await laptop.syncNow();
    phone.update("events", id, { title: "Phone" });
    laptop.update("events", id, { title: "Laptop", notes: "Bring forms" });
    await phone.syncNow();
    await laptop.syncNow();

    const [conflict] = laptop.getSnapshot().conflicts;
    expect(conflict.conflict).toEqual(["title"]);
    expect(laptop.find("events", id)!.title).toBe("Laptop");
    expect(remote.all<PlannerEvent>("events")[0].title).toBe("Phone");

    laptop.resolveConflict(conflict.key, keep);
    await laptop.syncNow();
    await phone.syncNow();
    for (const s of [phone, laptop]) {
      expect(s.find("events", id)).toMatchObject({
        title: keep === "mine" ? "Laptop" : "Phone",
        notes: "Bring forms",
      });
    }
  });

  it("doesn't let an unresolved conflict hold back or leak into other changes", async () => {
    const [phone, laptop] = [device(), device()];
    const { id } = phone.insert("events", event);
    await phone.syncNow();
    await laptop.syncNow();
    phone.update("events", id, { title: "Phone" });
    laptop.update("events", id, { title: "Laptop" });
    await phone.syncNow();
    laptop.insert("events", { ...event, title: "Second" });
    await laptop.syncNow();
    expect(remote.all<PlannerEvent>("events").map((e) => e.title).sort()).toEqual(["Phone", "Second"]);
  });

  it("combines the same day's check-in made offline on both", async () => {
    const [phone, laptop] = [device(), device()];
    saveDailyLog(phone, "2027-01-05", { water_oz: 40 });
    saveDailyLog(laptop, "2027-01-05", { steps: 9000 });
    await phone.syncNow();
    await laptop.syncNow();
    expect(remote.all<DailyLog>("daily_logs")).toHaveLength(1);
    expect(remote.all<DailyLog>("daily_logs")[0]).toMatchObject({ water_oz: 40, steps: 9000 });
    expect(laptop.getSnapshot().conflicts).toEqual([]);
  });

  it("retries on top of a save that landed first", async () => {
    const [phone, laptop] = [device(), device()];
    phone.insert("events", event);
    laptop.insert("events", { ...event, title: "Recital" });
    remote.beforeWrite = () => phone.syncNow();
    await laptop.syncNow();
    expect(remote.all("events")).toHaveLength(2);
    expect(titles(laptop).sort()).toEqual(["Dentist", "Recital"]);
  });

  it("passes on deletions", async () => {
    const [phone, laptop] = [device(), device()];
    const { id } = phone.insert("events", event);
    await phone.syncNow();
    await laptop.syncNow();
    laptop.remove("events", id);
    await laptop.syncNow();
    await phone.syncNow();
    expect(titles(phone)).toEqual([]);
  });
});

describe("when syncing fails", () => {
  it("keeps the change, survives a restart and sends it later", async () => {
    const db = memoryDb();
    const phone = device(db);
    remote.online = false;
    phone.insert("events", event);
    await phone.syncNow();
    expect(phone.getSnapshot()).toMatchObject({ sync: "waiting", unsent: 1 });
    await phone.close();

    const reopened = device(db);
    await reopened.load();
    expect(titles(reopened)).toEqual(["Dentist"]);
    remote.online = true;
    await reopened.syncNow();
    expect(remote.all("events")).toHaveLength(1);
    expect(reopened.getSnapshot().unsent).toBe(0);
  });

  it("keeps an edit made while a save is on its way", async () => {
    const phone = device();
    const { id } = phone.insert("events", event);
    remote.beforeWrite = () => phone.update("events", id, { title: "Edited meanwhile" });
    await phone.syncNow();
    await phone.syncNow();
    expect(remote.all<PlannerEvent>("events")[0].title).toBe("Edited meanwhile");
    expect(phone.getSnapshot().unsent).toBe(0);
  });

  it("says so when the browser can't save", async () => {
    const phone = device({ ...memoryDb(), write: () => Promise.reject(new Error("full")) });
    phone.insert("events", event);
    await phone.close();
    await Promise.resolve();
    expect(new Store(null).getSnapshot().storageOk).toBe(false);
    const other = device({ ...memoryDb(), write: () => Promise.reject(new Error("full")) });
    other.insert("events", event);
    await new Promise((r) => setTimeout(r));
    expect(other.getSnapshot().storageOk).toBe(false);
    expect(titles(other)).toEqual(["Dentist"]);
  });
});

describe("only what changed is written", () => {
  it("doesn't save again when nothing changed", async () => {
    const phone = device();
    const { id } = phone.insert("events", event);
    await phone.syncNow();
    phone.update("events", id, { title: "Dentist" });
    await phone.syncNow();
    expect(remote.writes).toBe(1);
  });
});

describe("backups", () => {
  it("restores what is missing without touching what is there", () => {
    const store = new Store(null);
    const kept = store.insert("events", event);
    const lost = store.insert("events", { ...event, title: "Recital" });
    const file = exportBackup(store.getSnapshot());
    const other = new Store(null);
    other.insert("events", { ...event, title: "Newer title" }, kept.id);
    expect(importBackup(other, file)).toBe(1);
    expect(other.find("events", kept.id)!.title).toBe("Newer title");
    expect(other.find("events", lost.id)!.title).toBe("Recital");
  });
  it.each(["nope", "{}", "null", '{"app":"other","tables":{}}'])("refuses %s", (text) => {
    expect(() => importBackup(new Store(null), text)).toThrow("isn't a dashboard backup");
  });
});
