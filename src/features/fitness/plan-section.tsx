"use client";

import { useState } from "react";
import { Check, Choice, ConfirmButton, Disclosure, plural, Tag } from "@/components/ui";
import { approvePlan, draftPlan, removePlan } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { CoachSetup, Focus, TrainingPlan } from "@/data/schema";
import { FOCUS, NO_TWEAKS, planWeeks, type Tweaks } from "@/lib/coach/plan";
import { addMonths, monthName, monthOf, resetWeek, weekLabel, weekStart } from "@/lib/dates";
import { defaultSetup, SetupForm } from "./setup-form";
import { WorkoutForm } from "./workout-form";

/** The month worth planning: this one while it has two weeks left to plan, then the next. */
function planMonth(today: string): string {
  const from = resetWeek(today);
  const left = planWeeks(monthOf(from)).filter((w) => w >= from);
  return left.length >= 2 ? monthOf(from) : addMonths(monthOf(from), 1);
}

export function PlanSection() {
  const { data, today } = useDashboard();
  const first = planMonth(today);
  const [month, setMonth] = useState(first);
  const [asking, setAsking] = useState(false);
  const planFor = (m: string) => data.training_plans.find((p) => p.month === m);
  const plan = planFor(month);
  const current = monthOf(weekStart(today));
  const months = [...new Set([...(planFor(current) ? [current] : []), first, addMonths(first, 1)])];
  return (
    <div className="stack">
      <Choice
        label="Month"
        hideLabel
        options={months.map((m) => ({ value: m, label: monthName(m) }))}
        value={month}
        onChange={(m) => {
          setMonth(m);
          setAsking(false);
        }}
      />
      {asking ? (
        <NewPlan key={month} month={month} plan={plan} onDone={() => setAsking(false)} />
      ) : plan ? (
        <PlanReview key={plan.id} plan={plan} onRestart={() => setAsking(true)} />
      ) : (
        <>
          <p>No coach plan for {monthName(month)}. Choose a focus and I’ll draft one for you to approve.</p>
          <button className="primary" onClick={() => setAsking(true)}>
            Suggest fitness plan
          </button>
        </>
      )}
    </div>
  );
}

/** Two questions at most: the focus, and whether last time's setup still holds. */
function NewPlan({ month, plan, onDone }: { month: string; plan?: TrainingPlan; onDone: () => void }) {
  const { store, data, today } = useDashboard();
  const previous =
    plan ??
    [...data.training_plans].filter((p) => p.month < month).sort((a, b) => b.month.localeCompare(a.month))[0];
  const [focus, setFocus] = useState<Focus | null>(plan?.focus ?? null);
  const [setup, setSetup] = useState<CoachSetup>(() => {
    const weekly = data.workouts.filter((w) => !w.week_start).map((w) => w.id);
    const base = previous?.setup ?? defaultSetup(weekly);
    // A class removed since then is no longer something to plan around.
    return { ...base, keep: base.keep.filter((id) => weekly.includes(id)) };
  });
  const ready = focus && setup.places.length > 0;
  return (
    <div className="stack">
      <h3>{monthName(month)} plan</h3>
      <Choice
        label="What is this month about? Choose one."
        options={(Object.keys(FOCUS) as Focus[]).map((value) => ({ value, label: FOCUS[value].label }))}
        value={focus}
        onChange={setFocus}
      />
      {focus && (
        <>
          <p className="muted">
            {previous ? "Is all of this still true? Change what isn’t." : "A few basics, so the plan fits you."}
          </p>
          <SetupForm setup={setup} onChange={setSetup} open={!previous} />
          <button
            className="primary"
            disabled={!ready}
            onClick={() => {
              draftPlan(store, { month, from: resetWeek(today), focus, setup, tweaks: NO_TWEAKS });
              onDone();
            }}
          >
            Write my draft
          </button>
        </>
      )}
      <button className="quiet" onClick={onDone}>
        Cancel
      </button>
    </div>
  );
}

function PlanReview({ plan, onRestart }: { plan: TrainingPlan; onRestart: () => void }) {
  const { store, data, today } = useDashboard();
  const [tweaks, setTweaks] = useState<Tweaks>(NO_TWEAKS);
  const [clear, setClear] = useState(false);
  const from = resetWeek(today);
  const workouts = data.workouts.filter((w) => w.plan_id === plan.id);
  const weeks = planWeeks(plan.month).filter((w) => workouts.some((x) => x.week_start === w));
  const draft = plan.status === "draft";
  const older = data.workouts.filter(
    (w) => !w.plan_id && w.status === "draft" && w.week_start && w.week_start >= from && weeks.includes(w.week_start),
  );
  const rewrite = (patch: Partial<Tweaks>) => {
    const next = { ...tweaks, ...patch };
    setTweaks(next);
    draftPlan(store, { month: plan.month, from, focus: plan.focus, setup: plan.setup, tweaks: next });
  };
  return (
    <>
      <div className="line">
        <h3>{FOCUS[plan.focus].label}</h3>
        <Tag kind={plan.status} />
      </div>
      <div className="stack tight">
        {plan.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </div>
      {weeks.map((week) => {
        const sessions = workouts.filter((w) => w.week_start === week);
        return (
          <Disclosure
            key={week}
            title={weekLabel(week)}
            summary={sessions.map((s) => s.title).join(", ")}
          >
            {sessions.map((w) => (
              <Disclosure key={w.id} title={w.title} summary={`${w.duration_min} min`} tag={<Tag kind={w.status} />}>
                <WorkoutForm workout={w} week={week} />
              </Disclosure>
            ))}
          </Disclosure>
        );
      })}
      {draft ? (
        <>
          {weeks.length > 0 && (
            <div className="field" role="group" aria-label="Change this draft">
              <span aria-hidden>Not quite right? This rewrites the draft.</span>
              <div className="chips">
                <button className="chip" onClick={() => rewrite({ round: tweaks.round + 1 })}>
                  Try again
                </button>
                <button className="chip" aria-pressed={tweaks.easier} onClick={() => rewrite({ easier: !tweaks.easier })}>
                  Make it easier
                </button>
                <button className="chip" aria-pressed={tweaks.shorter} onClick={() => rewrite({ shorter: !tweaks.shorter })}>
                  Make it shorter
                </button>
                <button className="chip" aria-pressed={tweaks.aroundKids} onClick={() => rewrite({ aroundKids: !tweaks.aroundKids })}>
                  Work around my kids
                </button>
              </div>
            </div>
          )}
          {older.length > 0 && (
            <Check
              checked={clear}
              onChange={setClear}
              label={
                <>
                  Remove {plural(older.length, "older draft")} for the same weeks
                  <small>Otherwise Sunday Reset will offer both.</small>
                </>
              }
            />
          )}
          <div className="row">
            <button
              className="primary"
              onClick={() => {
                if (clear) older.forEach((w) => store.remove("workouts", w.id));
                approvePlan(store, plan);
              }}
            >
              Approve plan
            </button>
            <button onClick={onRestart}>Change focus or setup</button>
            <ConfirmButton question="Discard this draft?" confirm="Discard" onConfirm={() => removePlan(store, plan, from)}>
              Discard
            </ConfirmButton>
          </div>
          <p className="muted small">
            Approving puts nothing on your planner. You choose the days each week in Sunday Reset.
          </p>
        </>
      ) : (
        <>
          <p className="muted">You choose each week’s days in Sunday Reset.</p>
          <ConfirmButton
            question="A new draft replaces the rest of this month’s sessions. They leave Sunday Reset until you approve it. What’s on your planner stays."
            confirm="Write a new draft"
            onConfirm={onRestart}
          >
            Change the rest of the month
          </ConfirmButton>
        </>
      )}
    </>
  );
}
