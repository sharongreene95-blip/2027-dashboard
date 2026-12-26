"use client";

import { Choice, ConfirmButton, NumberField, TextField } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { Workout } from "@/data/schema";
import { weekLabel } from "@/lib/dates";

export function WorkoutForm({ workout, week }: { workout: Workout; week: string }) {
  const { store } = useDashboard();
  const save = (patch: Partial<Workout>) => store.update("workouts", workout.id, patch);
  const only = workout.week_start ?? week;
  return (
    <>
      <TextField label="Name" required value={workout.title} onSave={(title) => save({ title: title.trim() })} />
      <NumberField label="Length" suffix="min" min={5} max={480} value={workout.duration_min} onSave={(duration_min) => save({ duration_min })} />
      <Choice
        label="Offer it"
        options={[
          { value: "every", label: "Every week" },
          { value: "one", label: weekLabel(only) },
        ]}
        value={workout.week_start ? "one" : "every"}
        onChange={(v) => save({ week_start: v === "one" ? only : null })}
      />
      <TextField label="Notes" multiline value={workout.notes} onSave={(notes) => save({ notes })} />
      <TextField label="Home version" multiline value={workout.home_version} onSave={(home_version) => save({ home_version })} />
      <TextField label="Planet Fitness version" multiline value={workout.gym_version} onSave={(gym_version) => save({ gym_version })} />
      <TextField label="CrossFit version" multiline value={workout.crossfit_version} onSave={(crossfit_version) => save({ crossfit_version })} />
      <ConfirmButton
        question="Remove this workout? Sessions already on your planner stay."
        confirm="Remove"
        onConfirm={() => store.remove("workouts", workout.id)}
      >
        Remove workout
      </ConfirmButton>
    </>
  );
}
