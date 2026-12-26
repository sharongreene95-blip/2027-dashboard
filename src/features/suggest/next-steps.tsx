"use client";

import { useState } from "react";
import { useDashboard } from "@/data/provider";
import { timedBlocks } from "@/lib/calendar/blocks";
import { localMinute, monthOf, resetWeek, timeLabel } from "@/lib/dates";
import { type Energy, freeStart, nextSteps, NO_TWEAK, type Tweak } from "@/lib/suggest";
import { dislikedIdeas, IdeaList } from "./idea-list";
import { type Question, SuggestFlow } from "./suggest-flow";

type Answers = { energy: Energy; minutes: number };
const QUESTIONS: Question<Answers>[] = [
  {
    key: "energy",
    label: "How’s your energy?",
    options: [
      { value: "low", label: "Low" },
      { value: "ok", label: "OK" },
      { value: "good", label: "Good" },
    ],
  },
  {
    key: "minutes",
    label: "How long do you have?",
    options: [
      { value: 10, label: "10 min" },
      { value: 20, label: "20 min" },
      { value: 60, label: "An hour" },
    ],
  },
];

export function NextSteps() {
  const { store, data, prefs, today } = useDashboard();
  const [added, setAdded] = useState<Record<string, string>>({});
  const todays = data.events.filter((e) => e.date === today).sort((a, b) => a.start_min - b.start_min);
  const month = monthOf(today);
  const active = (row: { month: string; status: string }) => row.month === month && row.status === "active";
  const source = {
    blocks: todays.filter((e) => !e.done),
    goals: data.monthly_goals.filter(active),
    milestones: data.milestones.filter(active),
    resetDue: !data.weekly_plans.some((p) => p.week_start === resetWeek(today) && p.status !== "draft"),
  };
  return (
    <SuggestFlow<Answers, Tweak>
      button="Suggest next steps"
      questions={QUESTIONS}
      start={NO_TWEAK}
      says={["again", "easier", "shorter", "aroundKids"]}
    >
      {(answers, tweak) => (
        <IdeaList
          ideas={nextSteps(source, answers, tweak, dislikedIdeas(data.feedback))}
          accepted={(idea) => added[idea.key]}
          accept={(idea) =>
            idea.event_id
              ? null
              : {
                  label: "Add to today",
                  run: () => {
                    const start = freeStart([...todays, ...timedBlocks(data.calendars, [today])], Math.max(localMinute(), prefs.day_start), prefs.day_end, idea.minutes);
                    if (start === null) return setAdded({ ...added, [idea.key]: "No free time left today. That’s an answer too." });
                    store.insert("events", { title: idea.title, category: "personal", date: today, start_min: start, duration_min: idea.minutes });
                    setAdded({ ...added, [idea.key]: `Added at ${timeLabel(start)}.` });
                  },
                }
          }
        />
      )}
    </SuggestFlow>
  );
}
