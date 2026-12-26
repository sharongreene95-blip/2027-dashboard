"use client";

import { useState } from "react";
import { Bar, Check, Choice, NumberField, TextField } from "@/components/ui";
import { saveDailyLog } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { BLANK, type Draft } from "@/data/schema";
import { addDays } from "@/lib/dates";

export const ONE_TO_FIVE = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));

export function CheckIn() {
  const { store, data, prefs, today } = useDashboard();
  const [yesterday, setYesterday] = useState(false);
  const date = yesterday ? addDays(today, -1) : today;
  const log = data.daily_logs.find((l) => l.date === date) ?? BLANK.daily_logs;
  const save = (patch: Partial<Draft<"daily_logs">>) => saveDailyLog(store, date, patch);
  const shows = (item: (typeof prefs.daily_items)[number]) => prefs.daily_items.includes(item);
  if (!prefs.daily_items.length) return null;
  return (
    // The key gives each day its own text boxes.
    <section className="card stack" key={date}>
      <header className="card-head">
        <h2>{yesterday ? "Yesterday’s check-in" : "Check-in"}</h2>
        <button className="quiet small" onClick={() => setYesterday(!yesterday)}>
          {yesterday ? "Back to today" : "Fill in yesterday"}
        </button>
      </header>
      {shows("water") && (
        <div className="stack tight">
          <div className="water">
            <span>
              Water <strong>{log.water_oz.toLocaleString("en-US")}</strong>
              <span className="muted"> of {prefs.water_target_oz.toLocaleString("en-US")} oz</span>
            </span>
            <button
              aria-label={`Remove ${prefs.water_step_oz} oz`}
              disabled={!log.water_oz}
              onClick={() => save({ water_oz: Math.max(0, log.water_oz - prefs.water_step_oz) })}
            >
              −
            </button>
            <button
              aria-label={`Add ${prefs.water_step_oz} oz`}
              onClick={() => save({ water_oz: Math.min(1000, log.water_oz + prefs.water_step_oz) })}
            >
              + {prefs.water_step_oz}
            </button>
          </div>
          <Bar label="Water" percent={(log.water_oz / prefs.water_target_oz) * 100} />
        </div>
      )}
      {shows("steps") && (
        <NumberField
          label="Steps"
          suffix={`of ${prefs.steps_target.toLocaleString("en-US")}`}
          max={200_000}
          value={log.steps}
          onSave={(steps) => save({ steps })}
        />
      )}
      {shows("food") && (
        <Check label="Food logged" checked={log.food_logged} onChange={(food_logged) => save({ food_logged })} />
      )}
      {shows("energy") && (
        <Choice label="Energy" options={ONE_TO_FIVE} value={log.energy} onChange={(energy) => save({ energy })} />
      )}
      {shows("note") && <TextField label="Note" value={log.note} onSave={(note) => save({ note })} />}
    </section>
  );
}
