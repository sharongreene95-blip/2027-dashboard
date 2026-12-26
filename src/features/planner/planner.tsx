"use client";

import { useState } from "react";
import { useDashboard } from "@/data/provider";
import type { PlannerEvent } from "@/data/schema";
import { allDayBlocks, timedBlocks } from "@/lib/calendar/blocks";
import { addDays, weekDays, weekLabel, weekStart } from "@/lib/dates";
import { EventEditor, type EditorTarget } from "./event-editor";
import { SimplifyPanel } from "./simplify";
import { TimeGrid } from "./time-grid";

/** Seven columns need room to be readable, so a phone starts on today. */
const startsOnWeek = () => window.matchMedia("(min-width: 900px)").matches;

export function Planner() {
  const { today, data } = useDashboard();
  const [view, setView] = useState<"week" | "today">(() => (startsOnWeek() ? "week" : "today"));
  /** Null follows the current week, even as weeks pass. */
  const [chosenWeek, setWeek] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [simplifying, setSimplifying] = useState(false);

  const thisWeek = weekStart(today);
  const week = view === "today" ? thisWeek : (chosenWeek ?? thisWeek);
  const days = view === "today" ? [today] : weekDays(week);
  const events = data.events.filter((e) => e.date >= days[0] && e.date <= days[days.length - 1]);

  return (
    <section className="planner" aria-label="Weekly planner">
      <header className="planner-head">
        <h2>{view === "today" ? "Today" : weekLabel(week)}</h2>
        <div className="chips" role="group" aria-label="View">
          <button className="chip" aria-pressed={view === "week"} onClick={() => setView("week")}>
            Week
          </button>
          <button className="chip" aria-pressed={view === "today"} onClick={() => setView("today")}>
            Today only
          </button>
        </div>
        {view === "week" && (
          <div className="week-nav">
            <button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>
              ‹
            </button>
            <button disabled={week === thisWeek} onClick={() => setWeek(null)}>
              This week
            </button>
            <button aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>
              ›
            </button>
          </div>
        )}
      </header>

      <TimeGrid
        key={`${view}-${week}`}
        days={days}
        events={events}
        outside={timedBlocks(data.calendars, days)}
        allDay={allDayBlocks(data.calendars, days)}
        onAdd={(date, start_min) => setEditing({ date, start_min })}
        onOpen={(event: PlannerEvent) => setEditing(event)}
      />

      <footer className="planner-foot">
        <button onClick={() => setEditing({ date: days.includes(today) ? today : days[0], start_min: 9 * 60 })}>
          Add event
        </button>
        <button className="quiet" onClick={() => setSimplifying(true)}>
          Simplify my week
        </button>
      </footer>

      {editing && <EventEditor target={editing} onClose={() => setEditing(null)} />}
      {simplifying && <SimplifyPanel week={week} onClose={() => setSimplifying(false)} />}
    </section>
  );
}
