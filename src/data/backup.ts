import { BLANK, type Row, TABLES, type TableName } from "./schema";
import type { Snapshot, Store } from "./store";

const APP = "2027-dashboard";

export function exportBackup(snapshot: Snapshot): string {
  return JSON.stringify({ app: APP, format: 1, tables: snapshot.tables }, null, 2);
}

/** Adds everything in the file that isn't here yet. Never overwrites or deletes. */
export function importBackup(store: Store, text: string): number {
  let file: { app?: unknown; tables?: Record<string, unknown> };
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a dashboard backup.");
  }
  if (file?.app !== APP || !file.tables) throw new Error("That file isn't a dashboard backup.");
  let added = 0;
  for (const table of TABLES) {
    const rows = file.tables[table];
    if (!Array.isArray(rows)) continue;
    for (const row of rows as Row[]) {
      if (typeof row?.id !== "string" || store.find(table, row.id)) continue;
      store.insert(table, knownFields(table, row), row.id);
      added++;
    }
  }
  return added;
}

function knownFields(table: TableName, row: Row) {
  const values = row as unknown as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(BLANK[table])
      .filter((f) => f in values)
      .map((f) => [f, values[f]]),
  );
}
