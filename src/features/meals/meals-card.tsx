"use client";

import { useDashboard } from "@/data/provider";
import { shortWeekday, weekStart } from "@/lib/dates";

/** One quiet line, or a short list once something is planned. */
export function MealsCard({ onOpen }: { onOpen: () => void }) {
  const { data, today } = useDashboard();
  const meals = data.meal_plans.find((p) => p.week_start === weekStart(today))?.meals ?? [];
  return (
    <section className="card stack tight">
      <header className="card-head">
        <h2>Meals this week</h2>
        <button className="quiet small" aria-label="Open meals" onClick={onOpen}>
          Open
        </button>
      </header>
      {meals.length ? (
        <ul>
          {meals.map((m) => (
            <li key={m.id}>
              {m.title}
              {(m.date || m.leftovers) && (
                <span className="muted small"> {[m.date && shortWeekday(m.date), m.leftovers && "leftovers"].filter(Boolean).join(", ")}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">None planned.</p>
      )}
    </section>
  );
}
