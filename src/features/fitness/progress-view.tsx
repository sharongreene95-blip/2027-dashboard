"use client";

import { useState } from "react";
import { Choice, Disclosure } from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import { useDashboard } from "@/data/provider";
import { shortDate, weekLabel } from "@/lib/dates";
import { type Measure, MEASURES, periodStarts, weekly, WEEKS_SHOWN } from "@/lib/progress";

/** One chart at a time, for the last eight weeks. */
export function ProgressView() {
  const { data, prefs, today } = useDashboard();
  const [measure, setMeasure] = useState<Measure>("workouts");
  const hidden: Partial<Record<Measure, boolean>> = {
    weight: !prefs.track_items.includes("weight"),
    recovery: !prefs.track_items.includes("recovery"),
    food: !prefs.daily_items.includes("food"),
  };
  const options = (Object.keys(MEASURES) as Measure[]).filter((m) => !hidden[m]);
  const { label, unit, form } = MEASURES[measure];
  const points = weekly(measure, today, data);
  const periods = periodStarts(data.body_logs);
  const photos = data.body_logs.filter((l) => l.photo_note).sort((a, b) => b.date.localeCompare(a.date));
  const past = [...data.check_ins].sort((a, b) => b.week_start.localeCompare(a.week_start)).slice(0, 12);
  return (
    <div className="stack">
      <Choice label="Show" hideLabel options={options.map((m) => ({ value: m, label: MEASURES[m].label }))} value={measure} onChange={setMeasure} />
      <div>
        <h3>{label}</h3>
        <p className="muted small">{unit}</p>
      </div>
      {points.some((p) => p.value !== null) ? (
        <TrendChart
          key={measure}
          label={`${label}, ${unit}, last ${WEEKS_SHOWN} weeks`}
          form={form}
          scale={measure === "energy" || measure === "recovery" ? [1, 5] : undefined}
          points={points.map((p) => ({ short: shortDate(p.week), full: weekLabel(p.week), value: p.value }))}
        />
      ) : (
        <p className="muted">Nothing logged in the last {WEEKS_SHOWN} weeks. It shows up here once you do.</p>
      )}
      {measure === "weight" && (
        <p className="muted small">Weight moves a few pounds with water, salt, sleep and your cycle. Read the trend over a month, not a day.</p>
      )}
      {past.length > 0 && (
        <Disclosure title="Past check-ins">
          {past.map((c) => (
            <Disclosure
              key={c.id}
              title={weekLabel(c.week_start)}
              summary={[c.consistency && `consistency ${c.consistency}`, c.energy && `energy ${c.energy}`, c.recovery && `recovery ${c.recovery}`].filter(Boolean).join(" · ")}
            >
              {([["Went well", c.went_well], ["Difficult", c.difficult], ["Pain or limitations", c.pain], ["Change", c.change_next]] as const).map(
                ([name, text]) => text && <p key={name}><b>{name}:</b> {text}</p>,
              )}
            </Disclosure>
          ))}
        </Disclosure>
      )}
      {prefs.track_items.includes("period") && periods.length > 0 && (
        <Disclosure title="Period history" summary={`Last started ${shortDate(periods[0])}`}>
          <ul>
            {periods.slice(0, 12).map((day) => (
              <li key={day}>Started {shortDate(day)}</li>
            ))}
          </ul>
        </Disclosure>
      )}
      {prefs.track_items.includes("photos") && photos.length > 0 && (
        <Disclosure title="Progress photos" summary="Where to find them on your phone">
          <ul>
            {photos.map((l) => (
              <li key={l.id}>{shortDate(l.date)}: {l.photo_note}</li>
            ))}
          </ul>
        </Disclosure>
      )}
    </div>
  );
}
