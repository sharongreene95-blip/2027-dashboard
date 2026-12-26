"use client";

import { ConfirmButton, Disclosure, Tag } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import { monthLabel } from "@/lib/dates";
import { workoutsForWeek } from "@/lib/reset";
import { WorkoutForm } from "../fitness/workout-form";
import type { StepProps } from "./reset-panel";

export function DraftsStep({ week }: StepProps) {
  const { store, data } = useDashboard();
  const workouts = workoutsForWeek(week, data.workouts).filter((w) => w.status === "draft");
  const milestones = data.milestones.filter((m) => m.status === "draft");
  if (!workouts.length && !milestones.length) return <p>Nothing is waiting for your approval.</p>;
  return (
    <div className="stack">
      <p className="muted">Approve what you want. Nothing here is on your planner.</p>
      {milestones.map((m) => (
        <div className="decision" key={m.id}>
          <p>
            {m.title}
            <small>
              {data.annual_areas.find((a) => a.id === m.area_id)?.name} milestone, {monthLabel(m.month)}
            </small>
          </p>
          <button onClick={() => store.update("milestones", m.id, { status: "active" })}>Approve</button>
          <ConfirmButton question={`Remove “${m.title}”?`} confirm="Remove" onConfirm={() => store.remove("milestones", m.id)}>
            Remove
          </ConfirmButton>
        </div>
      ))}
      {workouts.map((w) => (
        <div className="decision" key={w.id}>
          <Disclosure title={w.title} summary={`Workout, ${w.duration_min} min`} tag={<Tag kind="draft" />}>
            <WorkoutForm workout={w} week={week} />
          </Disclosure>
          <button aria-label={`Approve ${w.title}`} onClick={() => store.update("workouts", w.id, { status: "approved" })}>
            Approve
          </button>
        </div>
      ))}
    </div>
  );
}
