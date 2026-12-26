"use client";

import { useState } from "react";
import { AddLine, Choice, Disclosure, Tag } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import { resetWeek, weekLabel } from "@/lib/dates";
import { WeeklyCheckInForm } from "./check-in-form";
import { CoachMemory } from "./memory";
import { PlanSection } from "./plan-section";
import { ProgressView } from "./progress-view";
import { TrackingForm } from "./tracking";
import { WorkoutForm } from "./workout-form";

const VIEWS = [
  { value: "plan", label: "Plan" },
  { value: "check-in", label: "Check-in" },
  { value: "track", label: "Track" },
  { value: "progress", label: "Progress" },
] as const;

export function FitnessPanel() {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("plan");
  return (
    <div className="stack">
      <Choice label="View" hideLabel options={[...VIEWS]} value={view} onChange={setView} />
      {view === "plan" && <PlanView />}
      {view === "check-in" && <WeeklyCheckInForm />}
      {view === "track" && <TrackingForm />}
      {view === "progress" && <ProgressView />}
      <p className="muted small">
        This is general coaching, not medical advice. See a doctor or physical therapist about pain, an
        injury or a health condition. Chest pain, fainting or trouble breathing needs
        emergency care.
      </p>
    </div>
  );
}

function PlanView() {
  const { store, data, today } = useDashboard();
  const week = resetWeek(today);
  const own = data.workouts
    .filter((w) => !w.plan_id && (!w.week_start || w.week_start >= week))
    .sort((a, b) => (a.week_start ?? "").localeCompare(b.week_start ?? ""));
  return (
    <>
      <PlanSection />
      <Disclosure title="Your own workouts" summary={own.length ? `${own.length}, including weekly classes` : "Classes and one-offs"}>
        {own.map((w) => (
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
      </Disclosure>
      <CoachMemory />
    </>
  );
}
