"use client";

import { useState } from "react";
import { useDashboard } from "@/data/provider";
import type { MonthlyGoal } from "@/data/schema";
import { NO_TWEAK, type Obstacle, type Rhythm, stepsToward, type Tweak } from "@/lib/suggest";
import { dislikedIdeas, IdeaList } from "./idea-list";
import { type Question, SuggestFlow } from "./suggest-flow";

type Answers = { obstacle: Obstacle; minutes: number; rhythm: Rhythm };
const QUESTIONS: Question<Answers>[] = [
  {
    key: "obstacle",
    label: "What usually gets in the way?",
    options: [
      { value: "time", label: "No time" },
      { value: "forget", label: "I forget" },
      { value: "energy", label: "Low energy" },
      { value: "start", label: "Hard to start" },
    ],
  },
  {
    key: "minutes",
    label: "How long could one try be?",
    options: [10, 20, 30].map((value) => ({ value, label: `${value} min` })),
  },
  {
    key: "rhythm",
    label: "How often?",
    options: [
      { value: "daily", label: "Most days" },
      { value: "few", label: "2–3 days a week" },
      { value: "weekly", label: "Once a week" },
    ],
  },
];

/** "Suggest how to achieve this": accepted ideas become habits of the goal. */
export function GoalSteps({ goal }: { goal: MonthlyGoal }) {
  const { store, data } = useDashboard();
  const [added, setAdded] = useState<string[]>([]);
  return (
    <SuggestFlow<Answers, Tweak>
      button="Suggest how to achieve this"
      questions={QUESTIONS}
      start={NO_TWEAK}
      says={["again", "easier", "shorter", "aroundKids"]}
    >
      {(answers, tweak) => (
        <>
          <IdeaList
            ideas={stepsToward(goal, answers, tweak, dislikedIdeas(data.feedback))}
            accepted={(idea) => (added.includes(idea.title) ? "Added to this goal’s habits." : undefined)}
            accept={(idea) => ({
              label: "Add as a habit",
              run: () => {
                const sort = data.habits.filter((h) => h.goal_id === goal.id).length;
                store.insert("habits", { goal_id: goal.id, title: idea.title, duration_min: idea.minutes, hint: idea.why, sort });
                if (!goal.parts.includes("habits")) {
                  store.update("monthly_goals", goal.id, { parts: [...goal.parts, "habits"] });
                }
                setAdded([...added, idea.title]);
              },
            })}
          />
          <p className="muted small">Pick one. You choose its days in Sunday Reset.</p>
        </>
      )}
    </SuggestFlow>
  );
}
