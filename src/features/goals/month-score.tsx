"use client";

import { Bar, Choice, Disclosure, TextField } from "@/components/ui";
import { saveMonthlyReview } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { BLANK } from "@/data/schema";
import { monthName, monthOf } from "@/lib/dates";
import { scoreMonth } from "@/lib/score";
import { ONE_TO_FIVE } from "../today/check-in";

export function MonthScoreCard() {
  const { store, data, prefs, today } = useDashboard();
  const month = monthOf(today);
  const score = scoreMonth(month, today, data.events, data.daily_logs, prefs);
  const review = data.monthly_reviews.find((r) => r.month === month) ?? BLANK.monthly_reviews;
  return (
    <section className="card stack">
      <header className="card-head">
        <h2>{monthName(month)} so far</h2>
        {score.percent !== null && <strong>{score.percent}%</strong>}
      </header>
      {score.percent === null ? (
        <p className="muted">Your score starts with your first check-in or planned habit.</p>
      ) : (
        <>
          <Bar label="Month score" percent={score.percent} />
          <p className="muted small">
            {score.done.toLocaleString("en-US")} of {score.planned.toLocaleString("en-US")} done. Checked in{" "}
            {score.daysCheckedIn} of {score.daysSoFar} days. Missed check-ins don’t lower it.
          </p>
        </>
      )}
      <Disclosure
        key={month}
        title="Monthly review"
        summary={review.rating ? `You rated it ${review.rating} of 5` : "A minute to look back"}
      >
        <Choice
          label="How did it feel?"
          options={ONE_TO_FIVE}
          value={review.rating}
          onChange={(rating) => saveMonthlyReview(store, month, { rating })}
        />
        <TextField label="What went well?" multiline value={review.went_well} onSave={(went_well) => saveMonthlyReview(store, month, { went_well })} />
        <TextField label="What will you change next month?" multiline value={review.change_next} onSave={(change_next) => saveMonthlyReview(store, month, { change_next })} />
      </Disclosure>
    </section>
  );
}
