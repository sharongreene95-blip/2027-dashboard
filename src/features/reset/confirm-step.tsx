"use client";

import { plural } from "@/components/ui";
import { useNotice } from "@/components/undo";
import { confirmWeek, undoRevision } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { weekLabel } from "@/lib/dates";
import { isReady } from "@/lib/reset";
import type { StepProps } from "./reset-panel";
import { useWeekPlan } from "./use-week-plan";

export function ConfirmStep({ week, onDone }: StepProps) {
  const { store } = useDashboard();
  const notify = useNotice();
  const { items, plan } = useWeekPlan(week);
  const ready = items.filter(isReady);
  const habits = ready.filter((i) => i.kind === "habit").length;
  const label = weekLabel(week);
  if (plan?.status === "confirmed") {
    return (
      <div className="stack">
        <p>{label} is confirmed and on your planner. Go back to any step to change it.</p>
        <button className="primary" onClick={onDone}>
          Done
        </button>
      </div>
    );
  }
  const revising = plan?.status === "revising";
  return (
    <div className="stack">
      <p>
        {plural(habits, "habit block")} and {plural(ready.length - habits, "workout")} for {label}.
      </p>
      <p className="muted">
        {revising
          ? "Your planner still shows the week you confirmed before."
          : "Nothing is on your planner until you confirm. You can change the week later."}
      </p>
      <button
        className="primary"
        disabled={!ready.length && !revising}
        onClick={() => {
          confirmWeek(store, week);
          notify({ text: `${label} is on your planner.` });
          onDone();
        }}
      >
        Confirm week
      </button>
      <button
        onClick={() => {
          notify({ text: "Saved as a draft. Your planner hasn’t changed." });
          onDone();
        }}
      >
        Save as draft
      </button>
      {revising && (
        <button className="quiet" onClick={() => undoRevision(store, plan)}>
          Undo these changes
        </button>
      )}
    </div>
  );
}
