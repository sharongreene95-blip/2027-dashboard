"use client";

import { AddLine, Disclosure, Tag } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import { resetWeek, weekLabel } from "@/lib/dates";
import { WorkoutForm } from "./workout-form";

export function FitnessPanel() {
  const { store, data, today } = useDashboard();
  const week = resetWeek(today);
  const workouts = data.workouts.filter((w) => !w.week_start || w.week_start >= week);
  return (
    <div className="stack">
      <p className="muted">
        The coach that writes monthly plans comes in Phase 2. For now, keep your workouts here. You
        approve them and choose their days in Sunday Reset.
      </p>
      {workouts.map((w) => (
        <Disclosure
          key={w.id}
          title={w.title}
          summary={`${w.duration_min} min · ${w.week_start ? weekLabel(w.week_start) : "every week"}`}
          tag={<Tag kind={w.status} />}
        >
          <WorkoutForm workout={w} week={week} />
        </Disclosure>
      ))}
      <AddLine label="Add a workout" onAdd={(title) => store.insert("workouts", { title })} />
      <p className="muted small">
        This app offers general fitness tracking, not medical advice. Check with a doctor or physical
        therapist about pain, an injury or a health condition.
      </p>
    </div>
  );
}
