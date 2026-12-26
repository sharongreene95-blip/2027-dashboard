"use client";

import { AddLine, Choice, ConfirmButton, Disclosure, NumberField, TextField } from "@/components/ui";
import { removeGoal } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { GoalPart, MonthlyGoal } from "@/data/schema";
import { newId } from "@/lib/ids";
import { GoalSteps } from "../suggest/goal-steps";

const PARTS: { value: GoalPart; label: string }[] = [
  { value: "outcome", label: "Outcome" },
  { value: "habits", label: "Habits" },
  { value: "progress", label: "Progress bar" },
  { value: "measurements", label: "Measurements" },
  { value: "questions", label: "Review questions" },
  { value: "details", label: "Other details" },
];

export function GoalEditor({ goal }: { goal: MonthlyGoal }) {
  const { store } = useDashboard();
  const save = (patch: Partial<MonthlyGoal>) => store.update("monthly_goals", goal.id, patch);
  const has = (part: GoalPart) => goal.parts.includes(part);
  return (
    <>
      <TextField label="Goal" required value={goal.title} onSave={(title) => save({ title: title.trim() })} />
      <Choice
        label="Status"
        options={[
          { value: "active", label: "Active" },
          { value: "paused", label: "Paused" },
          { value: "complete", label: "Complete" },
        ]}
        value={goal.status}
        onChange={(status) => save({ status })}
      />
      {has("outcome") && (
        <TextField label="What you want to happen" multiline value={goal.outcome} onSave={(outcome) => save({ outcome })} />
      )}
      {has("habits") && <Habits goal={goal} />}
      {has("progress") && (
        <label className="field">
          <span>Progress: {goal.progress}%</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={goal.progress}
            onChange={(e) => save({ progress: Number(e.target.value) })}
          />
        </label>
      )}
      {has("measurements") && (
        <div className="stack tight">
          <h4>Measurements</h4>
          {goal.measurements.map((m) => {
            const change = (patch: Partial<typeof m>) =>
              save({ measurements: goal.measurements.map((x) => (x.id === m.id ? { ...x, ...patch } : x)) });
            return (
              <div className="row" key={m.id}>
                <TextField label={m.label} value={m.current} placeholder="Now" onSave={(current) => change({ current })} />
                <TextField label="Target" value={m.target} onSave={(target) => change({ target })} />
                <button
                  className="quiet"
                  aria-label={`Remove ${m.label}`}
                  onClick={() => save({ measurements: goal.measurements.filter((x) => x.id !== m.id) })}
                >
                  Remove
                </button>
              </div>
            );
          })}
          <AddLine
            label="Add a measurement"
            onAdd={(label) =>
              save({ measurements: [...goal.measurements, { id: newId(), label, target: "", current: "" }] })
            }
          />
        </div>
      )}
      {has("questions") && (
        <div className="stack tight">
          <h4>Review questions</h4>
          {goal.questions.map((q) => (
            <div className="row" key={q.id}>
              <TextField
                label={q.question}
                multiline
                value={q.answer}
                onSave={(answer) =>
                  save({ questions: goal.questions.map((x) => (x.id === q.id ? { ...x, answer } : x)) })
                }
              />
              <button
                className="quiet"
                aria-label={`Remove ${q.question}`}
                onClick={() => save({ questions: goal.questions.filter((x) => x.id !== q.id) })}
              >
                Remove
              </button>
            </div>
          ))}
          <AddLine
            label="Add a question"
            onAdd={(question) => save({ questions: [...goal.questions, { id: newId(), question, answer: "" }] })}
          />
        </div>
      )}
      {has("details") && (
        <TextField label="Other details" multiline value={goal.details} onSave={(details) => save({ details })} />
      )}
      <div>
        <GoalSteps goal={goal} />
      </div>
      <Disclosure title="Choose what this goal includes">
        <div className="chips">
          {PARTS.map(({ value, label }) => (
            <button
              key={value}
              className="chip"
              aria-pressed={has(value)}
              onClick={() =>
                save({ parts: PARTS.map((p) => p.value).filter((p) => (p === value ? !has(p) : has(p))) })
              }
            >
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">Hiding a part keeps what you wrote.</p>
      </Disclosure>
      <ConfirmButton
        question="Delete this goal and its habits? Your annual area and anything already on the planner stay."
        confirm="Delete goal"
        onConfirm={() => removeGoal(store, goal)}
      >
        Delete goal
      </ConfirmButton>
    </>
  );
}

function Habits({ goal }: { goal: MonthlyGoal }) {
  const { store, data } = useDashboard();
  const habits = data.habits.filter((h) => h.goal_id === goal.id).sort((a, b) => a.sort - b.sort);
  return (
    <div className="stack tight">
      <h4>Habits</h4>
      {habits.map((h) => (
        <Disclosure key={h.id} title={h.title} summary={`${h.duration_min} min`}>
          <TextField label="Habit" required value={h.title} onSave={(title) => store.update("habits", h.id, { title: title.trim() })} />
          <NumberField label="Length" suffix="min" min={5} max={480} value={h.duration_min} onSave={(duration_min) => store.update("habits", h.id, { duration_min })} />
          <TextField label="Reminder to yourself" value={h.hint} onSave={(hint) => store.update("habits", h.id, { hint })} />
          <ConfirmButton
            question="Remove this habit? Blocks already on your planner stay."
            confirm="Remove"
            onConfirm={() => store.remove("habits", h.id)}
          >
            Remove habit
          </ConfirmButton>
        </Disclosure>
      ))}
      <AddLine
        label="Add a habit"
        onAdd={(title) => store.insert("habits", { goal_id: goal.id, title, sort: habits.length })}
      />
      <p className="muted small">You choose the days and times in Sunday Reset.</p>
    </div>
  );
}
