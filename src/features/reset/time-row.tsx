"use client";

import { useDashboard } from "@/data/provider";
import { fromTimeInput, toTimeInput } from "@/lib/dates";

/** A time box with an "after bedtime" shortcut. */
export function TimeRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (minute: number) => void;
}) {
  const { prefs } = useDashboard();
  return (
    <div className="time-row">
      <label>
        <span>{label}</span>
        <input
          type="time"
          value={value === null ? "" : toTimeInput(value)}
          onChange={(e) => {
            const minute = fromTimeInput(e.target.value);
            if (minute !== null) onChange(minute);
          }}
        />
      </label>
      <button
        type="button"
        className="chip"
        aria-pressed={value === prefs.evening_min}
        aria-label={`${label}: after bedtime`}
        onClick={() => onChange(prefs.evening_min)}
      >
        After bedtime
      </button>
    </div>
  );
}
