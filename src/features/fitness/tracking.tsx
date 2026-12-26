"use client";

import { useState } from "react";
import { Check, Choice, Disclosure, NumberField, TextField } from "@/components/ui";
import { saveBodyLog, savePreferences } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { BLANK, type Draft, type TrackItem } from "@/data/schema";
import { hasPain } from "@/lib/coach/reply";
import { addDays, longDay } from "@/lib/dates";
import { ONE_TO_FIVE } from "../today/check-in";
import { PainNote } from "./check-in-form";

const ITEMS: { value: TrackItem; label: string }[] = [
  { value: "weight", label: "Weight" },
  { value: "recovery", label: "Recovery" },
  { value: "pain", label: "Pain or limitations" },
  { value: "period", label: "Period" },
  { value: "photos", label: "Progress photos" },
];

/** Private measurements. All optional, and never on the home screen. */
export function TrackingForm() {
  const { store, data, prefs, today } = useDashboard();
  const [date, setDate] = useState(today);
  const log = data.body_logs.find((l) => l.date === date) ?? BLANK.body_logs;
  const save = (patch: Partial<Draft<"body_logs">>) => saveBodyLog(store, date, patch);
  const shows = (item: TrackItem) => prefs.track_items.includes(item);
  return (
    <div className="stack" key={date}>
      <div className="week-nav">
        <button aria-label="Day before" onClick={() => setDate(addDays(date, -1))}>
          ‹
        </button>
        <h3>{date === today ? "Today" : longDay(date)}</h3>
        <button aria-label="Day after" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
          ›
        </button>
      </div>
      <p className="muted small">Fill in what’s useful and skip the rest. Water, steps and food are in the daily check-in.</p>
      {shows("weight") && (
        <NumberField label="Weight" suffix="lb" max={1000} decimals value={log.weight_lb} onSave={(weight_lb) => save({ weight_lb })} />
      )}
      {shows("recovery") && (
        <Choice label="Recovery, 1 is drained and 5 is fresh" options={ONE_TO_FIVE} value={log.recovery} onChange={(recovery) => save({ recovery })} />
      )}
      {shows("pain") && <TextField label="Pain or limitations" value={log.pain} onSave={(pain) => save({ pain })} />}
      {shows("pain") && hasPain(log.pain) && <PainNote />}
      {shows("period") && <Check label="Period today" checked={log.period} onChange={(period) => save({ period })} />}
      {shows("photos") && (
        <div>
          <TextField
            label="Progress photo"
            placeholder="Such as: Progress album, front view"
            value={log.photo_note}
            onSave={(photo_note) => save({ photo_note })}
          />
          <small>A note of where it is. The photo stays on your phone and is never uploaded.</small>
        </div>
      )}
      <Disclosure title="Choose what to track">
        {ITEMS.map(({ value, label }) => (
          <Check
            key={value}
            label={label}
            checked={shows(value)}
            onChange={(on) =>
              savePreferences(store, {
                track_items: ITEMS.map((i) => i.value).filter((i) => (i === value ? on : shows(i))),
              })
            }
          />
        ))}
        <p className="muted small">Hiding something keeps what you already logged.</p>
      </Disclosure>
    </div>
  );
}
