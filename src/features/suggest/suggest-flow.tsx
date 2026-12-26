"use client";

import { useState } from "react";
import { Choice } from "@/components/ui";

export interface Question<A> {
  key: keyof A & string;
  label: string;
  options: { value: string | number; label: string }[];
}

const SAY = {
  again: "Try again",
  easier: "Make this easier",
  shorter: "Make this shorter",
  aroundKids: "Work around my kids",
  cheaper: "Make this cheaper",
  quick: "I only have 20 minutes",
} as const;
export type Say = keyof typeof SAY;

/**
 * The shape every suggestion shares: a button, up to three short questions, then a
 * draft that can be changed in the person's words. Nothing starts by itself.
 */
export function SuggestFlow<A extends Record<string, string | number>, T extends { round: number }>({
  button,
  questions,
  start,
  says,
  children,
}: {
  button: string;
  questions: Question<A>[];
  start: T;
  says: Say[];
  children: (answers: A, tweak: T, close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Partial<A>>({});
  const [tweak, setTweak] = useState(start);
  const close = () => {
    setOpen(false);
    setAnswers({});
    setTweak(start);
  };
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}>
        {button}
      </button>
    );
  }
  const answered = questions.filter((q) => answers[q.key] !== undefined).length;
  const flags = tweak as unknown as Record<string, boolean>;
  return (
    <section className="suggest stack" aria-label={button}>
      {questions.slice(0, answered + 1).map((q) => (
        <Choice
          key={q.key}
          label={q.label}
          options={q.options}
          value={answers[q.key] ?? null}
          onChange={(value) => setAnswers({ ...answers, [q.key]: value })}
        />
      ))}
      {answered === questions.length && (
        <>
          {children(answers as A, tweak, close)}
          <div className="chips" role="group" aria-label="Change these suggestions">
            {says.map((say) => (
              <button
                key={say}
                type="button"
                className="chip"
                aria-pressed={say === "again" ? undefined : flags[say]}
                onClick={() =>
                  setTweak(say === "again" ? { ...tweak, round: tweak.round + 1 } : { ...tweak, [say]: !flags[say] })
                }
              >
                {SAY[say]}
              </button>
            ))}
          </div>
        </>
      )}
      <button type="button" className="quiet" onClick={close}>
        Close
      </button>
    </section>
  );
}
