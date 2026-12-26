"use client";

import { Bar, Disclosure, Tag } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { MonthlyGoal } from "@/data/schema";
import { NextSteps } from "../suggest/next-steps";
import { addMonths, monthName, monthOf } from "@/lib/dates";

export const goalsOf = (goals: MonthlyGoal[], month: string) =>
  goals.filter((g) => g.month === month).sort((a, b) => a.sort - b.sort);

export function GoalsCard({ onOpen }: { onOpen: () => void }) {
  const { data, today } = useDashboard();
  const month = monthOf(today);
  const next = addMonths(month, 1);
  const current = goalsOf(data.monthly_goals, month);
  // Before a month's first goals, look ahead instead of showing an empty card.
  const shown = current.length ? month : next;
  const goals = goalsOf(data.monthly_goals, shown);
  return (
    <section className="card stack">
      <header className="card-head">
        <h2>{goals.length ? `${monthName(shown)} goals` : `${monthName(month)} goals`}</h2>
        <button className="quiet small" onClick={onOpen}>
          Open
        </button>
      </header>
      {!goals.length && <p className="muted">None set.</p>}
      {goals.map((goal) => {
        const area = data.annual_areas.find((a) => a.id === goal.area_id);
        return (
          <Disclosure
            key={goal.id}
            title={goal.title}
            summary={area?.name}
            tag={goal.status !== "active" && <Tag kind={goal.status} />}
          >
            <GoalSummary goal={goal} />
          </Disclosure>
        );
      })}
      <div>
        <NextSteps />
      </div>
    </section>
  );
}

/** A goal's chosen parts, for reading. */
export function GoalSummary({ goal }: { goal: MonthlyGoal }) {
  const { data } = useDashboard();
  const habits = data.habits.filter((h) => h.goal_id === goal.id).sort((a, b) => a.sort - b.sort);
  const has = (part: MonthlyGoal["parts"][number]) => goal.parts.includes(part);
  return (
    <>
      {has("outcome") && goal.outcome && <p className="lines">{goal.outcome}</p>}
      {has("habits") && habits.length > 0 && (
        <ul>
          {habits.map((h) => (
            <li key={h.id}>{h.title}</li>
          ))}
        </ul>
      )}
      {has("progress") && <Bar label="Progress" percent={goal.progress} />}
      {has("measurements") && goal.measurements.length > 0 && (
        <ul>
          {goal.measurements.map((m) => (
            <li key={m.id}>
              {m.label}: {m.current || "not yet"}
              {m.target && ` of ${m.target}`}
            </li>
          ))}
        </ul>
      )}
      {has("details") && goal.details && <p className="lines">{goal.details}</p>}
    </>
  );
}
