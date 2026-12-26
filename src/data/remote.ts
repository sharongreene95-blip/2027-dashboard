import { type Row, TABLES, type TableName } from "./schema";

/**
 * Data is stored as JSON files. Tables that grow every week are split by the month
 * a row was created, so a change only rewrites a small file.
 */
const SPLIT: TableName[] = ["events", "plan_items"];

export type Files = Record<string, Row[]>;

export function fileFor(table: TableName, row: Pick<Row, "created_at">): string {
  return SPLIT.includes(table) ? `${table}/${row.created_at.slice(0, 7)}.json` : `${table}.json`;
}

export function tableOf(path: string): TableName | null {
  const name = path.replace(/(\/\d{4}-\d{2})?\.json$/, "");
  return TABLES.includes(name as TableName) ? (name as TableName) : null;
}

/** One row per line, sorted, so the file history shows exactly what changed. */
export function serialize(rows: Row[]): string {
  const sorted = [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
  return `[\n${sorted.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
}

export interface RemoteState {
  /** Identifies this exact state of the server's data. */
  revision: string;
  /** Identifies the content of each file. */
  hashes: Record<string, string>;
}

/** What the sync engine needs from a server. Tests use an in-memory one. */
export interface Remote {
  /** Null when nothing changed since `known`. */
  head(known: string | null): Promise<RemoteState | null>;
  read(path: string, hash: string): Promise<Row[]>;
  /**
   * Saves all files together, on top of `state`. Returns null, saving nothing,
   * when another device saved first.
   */
  write(state: RemoteState, files: Files, summary: string): Promise<RemoteState | null>;
}

export type RemoteProblem = "signed-out" | "unreachable";

export class RemoteError extends Error {
  constructor(
    readonly reason: RemoteProblem,
    message: string,
  ) {
    super(message);
  }
}

