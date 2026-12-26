"use client";

import { useState } from "react";
import { saveFeedback } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { FeedbackReason, Workout } from "@/data/schema";
import { adjust, type Adjusted, movementsOf } from "@/lib/coach/adjust";

const REASONS: { value: FeedbackReason; label: string }[] = [
  { value: "too_hard", label: "Too hard" },
  { value: "too_long", label: "Too long" },
  { value: "short_on_time", label: "I only have 20 minutes" },
  { value: "dislike", label: "I dislike a movement" },
];

/** Tells the coach what's wrong and offers one change. Nothing changes until it's accepted. */
export function WorkoutFeedback({
  workout,
  onUse,
}: {
  workout: Workout;
  onUse: (adjusted: Adjusted) => void;
}) {
  const { store, data, today } = useDashboard();
  const [reason, setReason] = useState<FeedbackReason | null>(null);
  const [offer, setOffer] = useState<Adjusted | null>(null);
  const [message, setMessage] = useState("");
  const moves = movementsOf(workout);

  const tell = (why: FeedbackReason, movement = "") => {
    saveFeedback(store, { topic: "workout", reason: why, about: movement || workout.title, date: today });
    const next = adjust(workout, why, data.feedback, movement);
    setOffer(next);
    setMessage(next ? "" : why === "dislike" ? "Noted. I have no good swap here, but new plans will leave it out." : "Noted for your next plan.");
  };
  return (
    <div className="stack tight">
      <div className="field" role="group" aria-label={`Tell the coach about ${workout.title}`}>
        <span aria-hidden>Tell the coach</span>
        <div className="chips">
          {REASONS.filter((r) => r.value !== "dislike" || moves.length).map((r) => (
            <button
              key={r.value}
              type="button"
              className="chip"
              aria-pressed={reason === r.value}
              onClick={() => {
                setReason(r.value);
                setOffer(null);
                setMessage("");
                if (r.value !== "dislike") tell(r.value);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      {reason === "dislike" && !offer && !message && (
        <div className="chips" role="group" aria-label="Which movement?">
          {moves.map((m) => (
            <button key={m} type="button" className="chip" onClick={() => tell("dislike", m)}>
              {m}
            </button>
          ))}
        </div>
      )}
      {offer && (
        <div className="ask" role="status">
          <p>{offer.change}</p>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                onUse(offer);
                setOffer(null);
                setReason(null);
                setMessage("Changed.");
              }}
            >
              Use this
            </button>
            <button type="button" className="quiet" onClick={() => { setOffer(null); setReason(null); setMessage("Kept as it was. I’ll remember for next time."); }}>
              Keep mine
            </button>
          </div>
        </div>
      )}
      {message && <p role="status" className="muted small">{message}</p>}
    </div>
  );
}
