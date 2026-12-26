"use client";

import { useState } from "react";
import { Choice } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import { addDays, resetWeek, weekLabel, weekStart } from "@/lib/dates";
import { ConfirmStep } from "./confirm-step";
import { DraftsStep } from "./drafts-step";
import { HabitsStep } from "./habits-step";
import { PreviewStep } from "./preview-step";
import { WorkoutsStep } from "./workouts-step";

const STEPS = [
  { title: "Habit times", Step: HabitsStep },
  { title: "Drafts to review", Step: DraftsStep },
  { title: "Workouts", Step: WorkoutsStep },
  { title: "Your week", Step: PreviewStep },
  { title: "Confirm", Step: ConfirmStep },
];

export interface StepProps {
  week: string;
  onDone: () => void;
}

/** One decision at a time. Choices are kept as a draft as soon as they are made. */
export function ResetPanel({ onDone }: { onDone: () => void }) {
  const { today } = useDashboard();
  const thisWeek = weekStart(today);
  const [week, setWeek] = useState(() => resetWeek(today));
  const [index, setIndex] = useState(0);
  const { title, Step } = STEPS[index];
  return (
    <div className="stack reset">
      <Choice
        label="Week to plan"
        hideLabel
        options={[thisWeek, addDays(thisWeek, 7)].map((w) => ({
          value: w,
          label: `${w === thisWeek ? "This week" : "Next week"}, ${weekLabel(w)}`,
        }))}
        value={week}
        onChange={(w) => {
          setWeek(w);
          setIndex(0);
        }}
      />
      <div>
        <p className="muted small">
          Step {index + 1} of {STEPS.length}
        </p>
        <h3 aria-live="polite">{title}</h3>
      </div>
      <Step key={`${week}-${index}`} week={week} onDone={onDone} />
      <footer className="row reset-foot">
        {index > 0 && <button onClick={() => setIndex(index - 1)}>Back</button>}
        {index < STEPS.length - 1 && (
          <button className="primary" onClick={() => setIndex(index + 1)}>
            Next
          </button>
        )}
      </footer>
    </div>
  );
}
