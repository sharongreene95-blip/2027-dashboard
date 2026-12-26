"use client";

import { useState } from "react";
import { Check, ConfirmButton, Disclosure, NumberField, plural } from "@/components/ui";
import { savePreferences } from "@/data/actions";
import { exportBackup, importBackup } from "@/data/backup";
import { useDashboard } from "@/data/provider";
import type { DailyItem, Patch } from "@/data/schema";
import { MIN_CODE_LENGTH } from "@/data/vault";
import { CodeField } from "@/features/gate/gate";
import { Calendars } from "@/features/calendar/calendars";
import { fromTimeInput, hourLabel, toTimeInput } from "@/lib/dates";
import { ConnectForm } from "./connect";

const DAILY: { value: DailyItem; label: string }[] = [
  { value: "water", label: "Water" },
  { value: "steps", label: "Steps" },
  { value: "food", label: "Food logged" },
  { value: "energy", label: "Energy" },
  { value: "note", label: "Note" },
];

export function PreferencesPanel() {
  const { store, data, prefs, snapshot, access, lock, connect, eraseThisDevice } = useDashboard();
  const save = (patch: Patch<"preferences">) => savePreferences(store, patch);
  const unsentWarning = snapshot.unsent
    ? `${plural(snapshot.unsent, "change")} on this device ${snapshot.unsent === 1 ? "hasn’t" : "haven’t"} synced and will be lost. `
    : "";
  return (
    <div className="stack">
      <Disclosure title="Daily check-in" summary="What you track, and your targets">
        <fieldset>
          <legend>Show each day</legend>
          {DAILY.map(({ value, label }) => (
            <Check
              key={value}
              label={label}
              checked={prefs.daily_items.includes(value)}
              onChange={(on) =>
                save({
                  daily_items: DAILY.map((d) => d.value).filter((d) =>
                    d === value ? on : prefs.daily_items.includes(d),
                  ),
                })
              }
            />
          ))}
        </fieldset>
        <NumberField label="Water target" suffix="oz" min={1} max={400} value={prefs.water_target_oz} onSave={(water_target_oz) => save({ water_target_oz })} />
        <NumberField label="Water added per tap" suffix="oz" min={1} max={200} value={prefs.water_step_oz} onSave={(water_step_oz) => save({ water_step_oz })} />
        <NumberField label="Step target" suffix="steps" min={1} max={100_000} value={prefs.steps_target} onSave={(steps_target) => save({ steps_target })} />
      </Disclosure>

      <Disclosure title="Planner" summary={`${hourLabel(prefs.day_start)} to ${hourLabel(prefs.day_end)}`}>
        <HourSelect label="Day starts" value={prefs.day_start} from={0} to={12} onSave={(day_start) => save({ day_start })} />
        <HourSelect label="Day ends" value={prefs.day_end} from={13} to={24} onSave={(day_end) => save({ day_end })} />
        <label className="field">
          <span>After bedtime means</span>
          <input
            type="time"
            value={toTimeInput(prefs.evening_min)}
            onChange={(e) => {
              const evening_min = fromTimeInput(e.target.value);
              if (evening_min !== null) save({ evening_min });
            }}
          />
        </label>
      </Disclosure>

      <Disclosure
        title="Google Calendar"
        summary={data.calendars.length ? "Imported copy, read-only" : "Not imported"}
      >
        <Calendars />
      </Disclosure>

      <Disclosure title="Sync" summary={access ? access.repo : "Only on this device"}>
        {access ? (
          <>
            <p>This device saves to your private GitHub repository.</p>
            <ConnectForm />
            <ConfirmButton
              question="Changes will stay on this device only until you connect again."
              confirm="Stop syncing"
              onConfirm={() => void connect(null)}
            >
              Stop syncing this device
            </ConfirmButton>
          </>
        ) : (
          <ConnectForm />
        )}
      </Disclosure>

      <Disclosure title="Backup" summary="Save or restore a copy">
        <Backup />
      </Disclosure>

      <Disclosure title="Login code" summary="Change your code">
        <ChangeCode />
      </Disclosure>

      <div className="row">
        <button onClick={lock}>Lock now</button>
        <ConfirmButton
          question={`This removes the app’s data from this device. ${unsentWarning}${access ? "Everything that synced stays in GitHub." : "Syncing is off, so nothing can bring it back. Save a backup first."}`}
          confirm="Clear this device"
          onConfirm={() => void eraseThisDevice()}
        >
          Clear this device
        </ConfirmButton>
      </div>
    </div>
  );
}

function HourSelect({
  label,
  value,
  from,
  to,
  onSave,
}: {
  label: string;
  value: number;
  from: number;
  to: number;
  onSave: (value: number) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onSave(Number(e.target.value))}>
        {Array.from({ length: to - from + 1 }, (_, i) => (from + i) * 60).map((m) => (
          <option key={m} value={m}>
            {hourLabel(m)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Backup() {
  const { store, snapshot, today } = useDashboard();
  const [message, setMessage] = useState("");
  return (
    <>
      <p>The file isn’t locked by your code, so keep it somewhere private.</p>
      <button
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob([exportBackup(snapshot)], { type: "application/json" }),
          );
          const link = Object.assign(document.createElement("a"), {
            href: url,
            download: `dashboard-backup-${today}.json`,
          });
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        }}
      >
        Save a backup
      </button>
      <label className="field">
        <span>Restore from a backup</span>
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const added = importBackup(store, await file.text());
              setMessage(
                added
                  ? `Added ${plural(added, "item")}. Nothing you already had was changed.`
                  : "Everything in that file is already here.",
              );
            } catch (error) {
              setMessage((error as Error).message);
            }
            e.target.value = "";
          }}
        />
      </label>
      <p role="status">{message}</p>
    </>
  );
}

function ChangeCode() {
  const { changeCode } = useDashboard();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (next.length < MIN_CODE_LENGTH) {
          return setMessage(`Use at least ${MIN_CODE_LENGTH} characters.`);
        }
        if (!(await changeCode(current, next))) return setMessage("Your current code isn’t right.");
        setCurrent("");
        setNext("");
        setMessage("Your code is changed on this device.");
      }}
    >
      <CodeField label="Current code" value={current} onChange={setCurrent} autoComplete="current-password" />
      <CodeField label="New code" value={next} onChange={setNext} autoComplete="new-password" />
      <button disabled={!current || !next}>Change code</button>
      <p role="status">{message}</p>
    </form>
  );
}
