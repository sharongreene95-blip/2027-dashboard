"use client";

import { useState } from "react";
import { Choice, TextField } from "@/components/ui";
import { saveCheckIn } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { BLANK, type Draft } from "@/data/schema";
import { coachReply, hasPain } from "@/lib/coach/reply";
import { addDays, weekday, weekLabel, weekStart } from "@/lib/dates";
import { ONE_TO_FIVE } from "../today/check-in";

export function WeeklyCheckInForm() {
  const { store, data, today } = useDashboard();
  const thisWeek = weekStart(today);
  const lastWeek = addDays(thisWeek, -7);
  // Early in the week, the one to look back on is the one that just ended.
  const [week, setWeek] = useState(weekday(today) < 3 ? lastWeek : thisWeek);
  const answers = data.check_ins.find((c) => c.week_start === week) ?? BLANK.check_ins;
  const save = (patch: Partial<Draft<"check_ins">>) => saveCheckIn(store, week, patch);
  const done = data.events.filter((e) => e.category === "workout" && e.done && weekStart(e.date) === week).length;
  const reply = coachReply(answers, done);
  return (
    <div className="stack" key={week}>
      <Choice
        label="Week"
        hideLabel
        options={[lastWeek, thisWeek].map((w) => ({
          value: w,
          label: `${w === thisWeek ? "This week" : "Last week"}, ${weekLabel(w)}`,
        }))}
        value={week}
        onChange={setWeek}
      />
      <Choice label="How consistent were you?" options={ONE_TO_FIVE} value={answers.consistency} onChange={(consistency) => save({ consistency })} />
      <Choice label="Energy" options={ONE_TO_FIVE} value={answers.energy} onChange={(energy) => save({ energy })} />
      <Choice label="Recovery" options={ONE_TO_FIVE} value={answers.recovery} onChange={(recovery) => save({ recovery })} />
      <TextField label="What went well?" multiline value={answers.went_well} onSave={(went_well) => save({ went_well })} />
      <TextField label="What was difficult?" multiline value={answers.difficult} onSave={(difficult) => save({ difficult })} />
      <TextField label="Pain or limitations" value={answers.pain} onSave={(pain) => save({ pain })} />
      <TextField label="What should change next week?" multiline value={answers.change_next} onSave={(change_next) => save({ change_next })} />
      {reply && (
        <div className="coach" role="status">
          <h4>Coach</h4>
          <p>{reply}</p>
        </div>
      )}
      {hasPain(answers.pain) && <PainNote />}
    </div>
  );
}

export function PainNote() {
  return (
    <p className="heads-up">
      Leave out anything that hurts; don’t train through it. If pain is sharp, comes with swelling or numbness, or lasts
      more than a week, see a doctor or physical therapist. I can’t diagnose it.
    </p>
  );
}
