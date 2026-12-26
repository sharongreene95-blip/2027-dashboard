"use client";

import { useState } from "react";
import { AddLine, Choice, Disclosure, Tag } from "@/components/ui";
import { carryGoal } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { addMonths, monthLabel, monthName, monthOf } from "@/lib/dates";
import { GoalEditor } from "./goal-editor";
import { goalsOf } from "./goals-card";
import { YearView } from "./year-view";

const MOST_GOALS = 3;

export function GoalsPanel() {
  const [view, setView] = useState<"month" | "year">("month");
  return (
    <div className="stack">
      <Choice
        label="View"
        hideLabel
        options={[
          { value: "month", label: "This month" },
          { value: "year", label: "The year" },
        ]}
        value={view}
        onChange={setView}
      />
      {view === "month" ? <MonthView /> : <YearView />}
    </div>
  );
}

function MonthView() {
  const { store, data, today } = useDashboard();
  const now = monthOf(today);
  const [month, setMonth] = useState(() =>
    goalsOf(data.monthly_goals, now).length || !goalsOf(data.monthly_goals, addMonths(now, 1)).length
      ? now
      : addMonths(now, 1),
  );
  const goals = goalsOf(data.monthly_goals, month);
  const room = MOST_GOALS - goals.length;
  const previous = goalsOf(data.monthly_goals, addMonths(month, -1)).filter(
    (g) => g.status !== "complete" && !goals.some((mine) => mine.title === g.title),
  );
  const areas = [...data.annual_areas].sort((a, b) => a.sort - b.sort);
  return (
    <>
      <div className="week-nav">
        <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          ‹
        </button>
        <h3>{monthLabel(month)}</h3>
        <button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
          ›
        </button>
      </div>
      {!goals.length && <p className="muted">No goals this month. That’s allowed.</p>}
      {goals.map((goal) => (
        <Disclosure
          key={goal.id}
          title={goal.title}
          summary={areas.find((a) => a.id === goal.area_id)?.name}
          tag={<Tag kind={goal.status} />}
        >
          <GoalEditor goal={goal} />
        </Disclosure>
      ))}
      {room > 0 && previous.length > 0 && (
        <Disclosure title={`Carry one over from ${monthName(addMonths(month, -1))}`}>
          {previous.map((g) => (
            <button key={g.id} onClick={() => carryGoal(store, g, month)}>
              {g.title}
            </button>
          ))}
        </Disclosure>
      )}
      {!areas.length ? (
        <p className="muted">Add an area under “The year” first, then set goals for it here.</p>
      ) : room > 0 ? (
        <NewGoal key={month} month={month} sort={goals.length} areas={areas} />
      ) : (
        <p className="muted small">Three is the most for one month, so each one gets real attention.</p>
      )}
    </>
  );
}

function NewGoal({ month, sort, areas }: { month: string; sort: number; areas: { id: string; name: string }[] }) {
  const { store } = useDashboard();
  const [area, setArea] = useState(areas[0].id);
  return (
    <Disclosure title="Add a goal">
      <Choice label="Area" options={areas.map((a) => ({ value: a.id, label: a.name }))} value={area} onChange={setArea} />
      <AddLine
        label="What’s the goal?"
        onAdd={(title) =>
          store.insert("monthly_goals", { area_id: area, month, title, sort, parts: ["outcome", "habits"] })
        }
      />
    </Disclosure>
  );
}
