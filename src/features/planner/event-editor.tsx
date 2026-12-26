"use client";

import { useState } from "react";
import { Check, Choice, Panel } from "@/components/ui";
import { useNotice } from "@/components/undo";
import { removeEvent, restoreEvent, updateEvent } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { Category, PlannerEvent } from "@/data/schema";
import { fromTimeInput, timeLabel, toTimeInput } from "@/lib/dates";
import { WorkoutDetails } from "../fitness/workout-details";
import { WorkoutFeedback } from "../fitness/workout-feedback";

export type EditorTarget = PlannerEvent | { date: string; start_min: number };

const KINDS: { value: Category; label: string }[] = [
  { value: "personal", label: "Personal" },
  { value: "family", label: "Family" },
  { value: "other", label: "Other" },
];
const LENGTHS = [5, 10, 15, 20, 30, 40, 45, 50, 60, 75, 90, 120, 180, 240, 360, 480];

const lengthLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(" ");
};

export function EventEditor({ target, onClose }: { target: EditorTarget; onClose: () => void }) {
  const { store, data, prefs } = useDashboard();
  const notify = useNotice();
  const event = "id" in target ? target : null;
  const [title, setTitle] = useState(event?.title ?? "");
  const [category, setCategory] = useState<Category>(event?.category ?? "personal");
  const [date, setDate] = useState(target.date);
  const [start, setStart] = useState<number | null>(target.start_min);
  const [duration, setDuration] = useState(event?.duration_min ?? 60);
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [done, setDone] = useState(event?.done ?? false);
  const [problem, setProblem] = useState("");

  const planned = category === "habit" || category === "workout";
  const item = event?.plan_item_id && data.plan_items.find((i) => i.id === event.plan_item_id);
  const workout = item && data.workouts.find((w) => w.id === item.workout_id);
  const lengths = LENGTHS.includes(duration) ? LENGTHS : [...LENGTHS, duration].sort((a, b) => a - b);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setProblem("Give it a name.");
    if (!date || start === null) return setProblem("Choose a day and time.");
    if (start + duration > 1440) return setProblem("This runs past midnight. Make it shorter.");
    const values = { title: title.trim(), category, date, start_min: start, duration_min: duration, notes, done };
    if (event) updateEvent(store, event, values);
    else store.insert("events", values);
    onClose();
  }

  return (
    <Panel title={event ? "Edit" : "Add event"} size="small" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label className="field">
          <span>Name</span>
          <input value={title} autoFocus={!event} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {!planned && <Choice label="Kind" options={KINDS} value={category} onChange={setCategory} />}
        <div className="row">
          <label className="field">
            <span>Day</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Starts</span>
            <input
              type="time"
              value={start === null ? "" : toTimeInput(start)}
              onChange={(e) => setStart(fromTimeInput(e.target.value))}
            />
          </label>
          <label className="field">
            <span>Length</span>
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {lengths.map((l) => (
                <option key={l} value={l}>
                  {lengthLabel(l)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {category === "habit" && !done && start !== prefs.evening_min && (
          <button type="button" className="quiet" onClick={() => setStart(prefs.evening_min)}>
            Move to after bedtime ({timeLabel(prefs.evening_min)})
          </button>
        )}
        {workout && (
          <>
            <WorkoutDetails workout={workout} />
            <WorkoutFeedback
              workout={{ ...workout, duration_min: duration }}
              // Changes this day only. The workout itself stays as written.
              onUse={(adjusted) => {
                setDuration(adjusted.duration_min);
                setNotes((old) => [adjusted.change, old].filter(Boolean).join("\n"));
              }}
            />
          </>
        )}
        <label className="field">
          <span>Notes</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {event && <Check label="Done" checked={done} onChange={setDone} />}
        {problem && (
          <p className="warn" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <button className="primary">Save</button>
          {event && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                removeEvent(store, event);
                notify({ text: `Removed ${event.title}.`, undo: () => restoreEvent(store, event) });
                onClose();
              }}
            >
              Remove
            </button>
          )}
        </div>
      </form>
    </Panel>
  );
}
