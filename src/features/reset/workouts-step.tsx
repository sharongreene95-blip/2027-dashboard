"use client";

import { Disclosure, Tag } from "@/components/ui";
import { chooseItem, skipWorkout, updateItem } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { PlanItem, Workout } from "@/data/schema";
import { shortWeekday, timeLabel } from "@/lib/dates";
import { workoutsForWeek } from "@/lib/reset";
import { WorkoutDetails } from "../fitness/workout-details";
import { WorkoutForm } from "../fitness/workout-form";
import type { StepProps } from "./reset-panel";
import { TimeRow } from "./time-row";
import { useWeekPlan } from "./use-week-plan";

export function WorkoutsStep({ week }: StepProps) {
  const { data } = useDashboard();
  const { items, days } = useWeekPlan(week);
  const all = workoutsForWeek(week, data.workouts);
  const approved = all.filter((w) => w.status === "approved");
  const drafts = all.length - approved.length;
  return (
    <div className="stack">
      {approved.length ? (
        <p className="muted">Choose a day for each, or skip it this week.</p>
      ) : (
        <p>No approved workouts for this week.</p>
      )}
      {drafts > 0 && <p className="muted">{drafts} still in drafts. Go back a step to approve.</p>}
      {approved.map((w) => (
        <WorkoutDay key={w.id} workout={w} week={week} days={days} item={items.find((i) => i.workout_id === w.id)} />
      ))}
    </div>
  );
}

function WorkoutDay({
  workout,
  week,
  days,
  item,
}: {
  workout: Workout;
  week: string;
  days: string[];
  item: PlanItem | undefined;
}) {
  const { store } = useDashboard();
  const chosen = item?.decision === "approved" ? item : undefined;
  const skipped = item?.decision === "skipped";
  const summary = chosen
    ? `${shortWeekday(chosen.date)} ${chosen.start_min === null ? "(needs a time)" : timeLabel(chosen.start_min)}`
    : skipped
      ? "Skipped this week"
      : "Choose a day";
  return (
    <Disclosure
      title={workout.title}
      summary={`${summary} · ${(chosen ?? workout).duration_min} min`}
      tag={chosen?.start_min != null ? <Tag kind="approved" /> : skipped && <Tag kind="skipped" />}
    >
      <div className="chips" role="group" aria-label={`Day for ${workout.title}`}>
        {days.map((day) => (
          <button
            key={day}
            className="chip day"
            aria-pressed={chosen?.date === day}
            onClick={() => chooseItem(store, week, { kind: "workout", workout }, day, chosen?.start_min ?? null)}
          >
            {shortWeekday(day)}
          </button>
        ))}
        <button className="chip" aria-pressed={skipped} onClick={() => skipWorkout(store, week, workout)}>
          Skip
        </button>
      </div>
      {chosen && (
        <TimeRow
          label={shortWeekday(chosen.date)}
          value={chosen.start_min}
          onChange={(start_min) => updateItem(store, chosen, { start_min })}
        />
      )}
      <WorkoutDetails workout={workout} />
      <Disclosure title="Edit this workout">
        <WorkoutForm workout={workout} week={week} />
      </Disclosure>
    </Disclosure>
  );
}
