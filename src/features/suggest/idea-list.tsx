"use client";

import { saveFeedback } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { Feedback } from "@/data/schema";
import type { Idea } from "@/lib/suggest";

export const dislikedIdeas = (feedback: Feedback[]) =>
  new Set(feedback.filter((f) => f.topic === "goal" && f.reason === "dislike").map((f) => f.about));

/** Draft ideas, each accepted or turned down on its own. */
export function IdeaList({
  ideas,
  accept,
  accepted,
}: {
  ideas: Idea[];
  /** The button for an idea, or what happened to it. */
  accept: (idea: Idea) => { label: string; run: () => void } | null;
  accepted: (idea: Idea) => string | undefined;
}) {
  const { store, today } = useDashboard();
  if (!ideas.length) return <p>I’m out of ideas for that. Change an answer, or try again.</p>;
  return (
    <div>
      {ideas.map((idea) => {
        const outcome = accepted(idea);
        const offer = accept(idea);
        return (
          <div className="idea" key={idea.key}>
            <p>
              {idea.title}
              <small>
                {idea.why} {idea.minutes} min.
              </small>
            </p>
            {outcome ? (
              <p className="muted small" role="status">
                {outcome}
              </p>
            ) : (
              <div className="row">
                {offer && (
                  <button type="button" onClick={offer.run}>
                    {offer.label}
                  </button>
                )}
                <button
                  type="button"
                  className="quiet"
                  aria-label={`I don’t like this: ${idea.title}`}
                  onClick={() => saveFeedback(store, { topic: "goal", reason: "dislike", about: idea.key, date: today })}
                >
                  I don’t like this
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
