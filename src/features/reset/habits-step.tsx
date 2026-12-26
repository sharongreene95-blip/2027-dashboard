"use client";

import { useState } from "react";
import { AddLine, Disclosure } from "@/components/ui";
import { chooseItem, updateItem } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { Habit, PlanItem } from "@/data/schema";
import { shortWeekday, timeLabel, weekday, weekLabel } from "@/lib/dates";
import { habitsForWeek, lastWeekTimes } from "@/lib/reset";
import type { StepProps } from "./reset-panel";
import { TimeRow } from "./time-row";
import { useWeekPlan } from "./use-week-plan";

export function HabitsStep({ week }: StepProps) {
  const { store, data } = useDashboard();
  const { items, days } = useWeekPlan(week);
  const habits = habitsForWeek(week, data.habits, data.monthly_goals);
  const chosen = items.filter((i) => i.kind === "habit" && i.decision === "approved");
  const last = lastWeekTimes(week, data.weekly_plans, data.plan_items);

  function useLast() {
    for (const item of last!.items) {
      const habit = habits.find((h) => h.title.trim().toLowerCase() === item.title.trim().toLowerCase());
      if (habit) chooseItem(store, week, { kind: "habit", habit }, days[weekday(item.date)], item.start_min);
    }
  }

  return (
    <div className="stack">
      {last && !chosen.length && (
        <button onClick={useLast}>Use the times from {weekLabel(last.from)}</button>
      )}
      {!habits.length && <p className="muted">No habits yet. Add one here, or to a monthly goal.</p>}
      {habits.map((habit) => (
        <HabitTimes key={habit.id} habit={habit} week={week} days={days} items={chosen.filter((i) => i.habit_id === habit.id)} />
      ))}
      <AddLine label="Add another habit" onAdd={(title) => store.insert("habits", { title, sort: 100 + habits.length })} />
    </div>
  );
}

function summary(items: PlanItem[]): string {
  if (!items.length) return "Not this week";
  const byTime = new Map<number | null, string[]>();
  for (const item of [...items].sort((a, b) => a.date.localeCompare(b.date))) {
    byTime.set(item.start_min, [...(byTime.get(item.start_min) ?? []), shortWeekday(item.date)]);
  }
  return [...byTime]
    .map(([time, names]) => `${names.join(", ")} ${time === null ? "(needs a time)" : timeLabel(time)}`)
    .join(" · ");
}

function HabitTimes({
  habit,
  week,
  days,
  items,
}: {
  habit: Habit;
  week: string;
  days: string[];
  items: PlanItem[];
}) {
  const { store } = useDashboard();
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const times = new Set(sorted.map((i) => i.start_min));
  const [byDay, setByDay] = useState(false);
  // One time for every day until the person wants them to differ.
  const separate = sorted.length === 1 || byDay || times.size > 1;
  const setAll = (start_min: number) => sorted.forEach((i) => updateItem(store, i, { start_min }));
  return (
    <Disclosure title={habit.title} summary={summary(items)}>
      {habit.hint && <p className="muted">{habit.hint}</p>}
      <div className="chips" role="group" aria-label={`Days for ${habit.title}`}>
        {days.map((day) => {
          const here = sorted.filter((i) => i.date === day);
          return (
            <button
              key={day}
              className="chip day"
              aria-pressed={here.length > 0}
              onClick={() => {
                if (here.length) here.forEach((i) => updateItem(store, i, { decision: "skipped" }));
                // A new day starts with the time chosen for the others.
                else chooseItem(store, week, { kind: "habit", habit }, day, sorted.at(-1)?.start_min ?? null);
              }}
            >
              {shortWeekday(day)}
            </button>
          );
        })}
      </div>
      {separate ? (
        sorted.map((item) => (
          <TimeRow
            key={item.id}
            label={shortWeekday(item.date)}
            value={item.start_min}
            onChange={(start_min) => updateItem(store, item, { start_min })}
          />
        ))
      ) : sorted.length > 1 ? (
        <>
          <TimeRow label="All days" value={sorted[0].start_min} onChange={setAll} />
          <button className="quiet" onClick={() => setByDay(true)}>
            Use different times
          </button>
        </>
      ) : null}
    </Disclosure>
  );
}
