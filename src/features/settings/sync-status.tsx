"use client";

import { Panel, plural } from "@/components/ui";
import type { Pending } from "@/data/local-db";
import { useDashboard } from "@/data/provider";
import { shortDate, timeLabel } from "@/lib/dates";

/** One quiet line that always tells the truth about where the data is. */
export function SyncStatus({ onOpen }: { onOpen: () => void }) {
  const { snapshot } = useDashboard();
  const { sync, unsent, conflicts, storageOk } = snapshot;
  if (!storageOk) {
    return (
      <p className="warn" role="alert">
        This device can’t save right now. Keep this page open until it says “Saved”.
      </p>
    );
  }
  if (sync === "local") {
    return (
      <button className="quiet small" onClick={onOpen}>
        Only on this device. Set up sync
      </button>
    );
  }
  if (sync === "signed-out") {
    return (
      <button className="quiet small warn" onClick={onOpen}>
        Sync stopped. Your changes are safe here. Reconnect
      </button>
    );
  }
  const waiting = unsent - conflicts.length;
  const text =
    sync === "waiting"
      ? waiting
        ? `${plural(waiting, "change")} saved here, waiting to sync`
        : "Offline. Showing your last synced copy"
      : waiting || sync === "syncing"
        ? "Syncing…"
        : "Saved";
  return <p className="muted small">{text}</p>;
}

const NAMES: Record<string, string> = {
  start_min: "Start time",
  duration_min: "Length",
  water_oz: "Water",
  food_logged: "Food logged",
  week_start: "Week",
  went_well: "What went well",
  change_next: "What to change",
  crossfit_version: "CrossFit version",
  gym_version: "Planet Fitness version",
  home_version: "Home version",
  daily_items: "Daily check-in",
};
const nameOf = (field: string) =>
  NAMES[field] ?? (field[0].toUpperCase() + field.slice(1)).replaceAll("_", " ").replace(/ min$/, "");

function show(field: string, value: unknown): string {
  if (field === "deleted") return value ? "Deleted" : "Kept";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === "") return "Empty";
  if (typeof value === "number") {
    if (field === "duration_min") return `${value} min`;
    return field.endsWith("_min") || field.startsWith("day_")
      ? timeLabel(value)
      : value.toLocaleString("en-US");
  }
  if (typeof value === "string") {
    return /^\d{4}-\d\d-\d\d$/.test(value) ? shortDate(value) : value;
  }
  if (Array.isArray(value)) {
    return (
      value
        .map((v) => (typeof v === "string" ? v : [v.label ?? v.question, v.current ?? v.answer].filter(Boolean).join(": ")))
        .join(", ") || "Empty"
    );
  }
  return String(value);
}

/** Asks which version to keep when two devices changed the same detail. */
export function ConflictPanel({ conflicts, onClose }: { conflicts: Pending[]; onClose: () => void }) {
  const { store } = useDashboard();
  const entry = conflicts[0];
  const row = store.find(entry.table, entry.id);
  const label = row && "title" in row ? row.title : row && "date" in row ? shortDate(row.date) : "This item";
  const mine = entry.patch;
  const theirs = entry.server as unknown as Record<string, unknown>;
  const more = conflicts.length - 1;
  return (
    <Panel title="Changed in two places" size="small" onClose={onClose}>
      <div className="stack">
        <p>
          <strong>{label}</strong> was changed on another device too. Which version is right?
        </p>
        <table className="versions">
          <thead>
            <tr>
              <th />
              <th>This device</th>
              <th>Other device</th>
            </tr>
          </thead>
          <tbody>
            {entry.conflict!.map((field) => (
              <tr key={field}>
                <th>{nameOf(field)}</th>
                <td>{show(field, mine[field])}</td>
                <td>{show(field, theirs[field])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row">
          <button onClick={() => store.resolveConflict(entry.key, "mine")}>Keep this device’s</button>
          <button onClick={() => store.resolveConflict(entry.key, "theirs")}>Keep the other</button>
        </div>
        {more > 0 && <p className="muted">{plural(more, "more item")} after this.</p>}
      </div>
    </Panel>
  );
}
