"use client";

import { Disclosure, plural } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { FeedbackReason } from "@/data/schema";
import { shortDate } from "@/lib/dates";

const SAID: Record<FeedbackReason, string> = {
  too_hard: "felt too hard",
  too_long: "ran too long",
  short_on_time: "needed a 20-minute version",
  dislike: "you’d rather not do this",
};

/** Everything the coach remembers, so nothing is a mystery and all of it can be forgotten. */
export function CoachMemory() {
  const { store, data } = useDashboard();
  const all = data.feedback
    .filter((f) => f.topic !== "meal")
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!all.length) return null;
  return (
    <Disclosure title="What I remember" summary={plural(all.length, "thing")}>
      {all.map((f) => (
        <div className="line" key={f.id}>
          <p>
            {f.about}
            <small>
              {SAID[f.reason]}, {shortDate(f.date)}
            </small>
          </p>
          <button className="quiet small" aria-label={`Forget ${f.about}`} onClick={() => store.remove("feedback", f.id)}>
            Forget
          </button>
        </div>
      ))}
    </Disclosure>
  );
}
