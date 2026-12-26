"use client";

import { Disclosure, plural } from "@/components/ui";
import { updateItem } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { addDays, longDay, shortDate, shortWeekday, timeLabel } from "@/lib/dates";
import { findConflicts, isFullDay } from "@/lib/planner";
import { previewBlocks } from "@/lib/reset";
import { SimplifyList } from "../planner/simplify";
import type { StepProps } from "./reset-panel";
import { useWeekPlan } from "./use-week-plan";

export function PreviewStep({ week }: StepProps) {
  const { store, data, today } = useDashboard();
  const oldest = data.calendars.map((c) => c.imported_on).sort()[0];
  const { items, events, outside, days } = useWeekPlan(week);
  const blocks = [...previewBlocks(items, events), ...outside];
  const conflicts = findConflicts(blocks);
  const untimed = items.filter((i) => i.decision === "approved" && i.start_min === null);
  const planned = new Map(items.map((i) => [i.id, i]));
  return (
    <div className="stack">
      {!blocks.length && <p className="muted">Nothing is planned yet.</p>}
      {oldest && oldest < addDays(today, -6) && (
        <p className="muted small">
          Your calendar copy is from {shortDate(oldest)}. Import it again under Preferences to include anything newer.
        </p>
      )}
      {untimed.length > 0 && (
        <p className="heads-up">
          {plural(untimed.length, "choice has", "choices have")} no time yet, so {untimed.length === 1 ? "it" : "they"} won’t be added:{" "}
          {untimed.map((i) => `${i.title} (${shortWeekday(i.date)})`).join(", ")}.
        </p>
      )}
      {conflicts.map(([a, b]) => (
        <p className="heads-up" key={`${a.id}-${b.id}`}>
          {shortWeekday(a.date)}: {a.title} ({timeLabel(a.start_min)}) overlaps {b.title} ({timeLabel(b.start_min)}).
        </p>
      ))}
      <div className="week-list">
        {days.map((day) => {
          const list = blocks.filter((b) => b.date === day).sort((a, b) => a.start_min - b.start_min);
          return (
            <section key={day} aria-label={longDay(day)}>
              <h4>
                {shortWeekday(day)} {Number(day.slice(8))}
                {isFullDay(list) && <span className="tag tag-paused">Full day</span>}
              </h4>
              {!list.length && <p className="muted small">Open</p>}
              {list.map((b) => (
                <p key={b.id} className={`mini block-${b.category}`}>
                  <span>{timeLabel(b.start_min)}</span> {b.title}
                </p>
              ))}
            </section>
          );
        })}
      </div>
      {blocks.length > 0 && (
        <Disclosure title="Simplify this week">
          <SimplifyList
            blocks={blocks}
            canDrop={(b) => planned.has(b.id)}
            onDrop={(ids) => ids.forEach((id) => updateItem(store, planned.get(id)!, { decision: "skipped" }))}
          />
        </Disclosure>
      )}
    </div>
  );
}
