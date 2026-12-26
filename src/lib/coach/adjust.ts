import type { Feedback, FeedbackReason, Workout } from "@/data/schema";
import { MOVES, shortName } from "./moves";
import { disliked } from "./plan";

const VERSIONS = ["home_version", "gym_version", "crossfit_version"] as const;
type Version = (typeof VERSIONS)[number];
const PLACE = { home_version: "home", gym_version: "gym", crossfit_version: "crossfit" } as const;

export type Adjusted = Pick<Workout, "duration_min" | "notes" | Version> & {
  /** What changed, in one sentence. Also works as a note for a single day. */
  change: string;
};

const LINE = /^\d+\.\s*(.+)$/;

const movesIn = (text: string) => text.split("\n").filter((l) => LINE.test(l)).map(shortName);

/** The names of a workout's movements, across its versions. */
export const movementsOf = (workout: Workout): string[] => [
  ...new Set(VERSIONS.flatMap((v) => movesIn(workout[v]))),
];

const keepFirst = (text: string, count: number) => {
  let seen = 0;
  return text
    .split("\n")
    .filter((line) => !LINE.test(line) || ++seen <= count)
    .join("\n");
};

/** A version of a workout that answers one piece of feedback. Null when there isn't one. */
export function adjust(
  workout: Workout,
  reason: FeedbackReason,
  feedback: Feedback[],
  movement = "",
): Adjusted | null {
  const { duration_min, notes, home_version, gym_version, crossfit_version } = workout;
  const versions = { home_version, gym_version, crossfit_version };
  const moves = Math.max(...VERSIONS.map((v) => movesIn(workout[v]).length));
  const shortened = (count: number) =>
    Object.fromEntries(VERSIONS.map((v) => [v, keepFirst(workout[v], count)])) as Record<Version, string>;
  const result = (change: string, patch: Partial<Adjusted> = {}): Adjusted => ({
    duration_min,
    ...versions,
    notes: [change, notes].filter(Boolean).join("\n"),
    change,
    ...patch,
  });

  if (reason === "short_on_time") {
    const change = moves
      ? "20-minute version: 3 minutes to warm up, then the first two moves back to back for 3 rounds."
      : "20-minute version: 5 minutes easy, 10 minutes at the planned effort, 5 minutes easy.";
    return result(change, { duration_min: Math.min(20, duration_min), ...(moves ? shortened(2) : {}) });
  }
  if (reason === "too_long") {
    if (duration_min <= 20) return null;
    const minutes = Math.max(20, duration_min - 15);
    const change =
      moves > 2 ? `Cut to ${minutes} minutes by leaving off the last move.` : `Cut to ${minutes} minutes. Stop when time is up.`;
    return result(change, { duration_min: minutes, ...(moves > 2 ? shortened(moves - 1) : {}) });
  }
  if (reason === "too_hard") {
    return result(
      moves
        ? "Easier: one set less of each move, lighter weight, and stop with 4 good reps left."
        : "Easier: keep it slow enough to talk, and walk whenever you need to.",
    );
  }
  return swap(workout, feedback, movement, result);
}

function swap(
  workout: Workout,
  feedback: Feedback[],
  movement: string,
  result: (change: string, patch?: Partial<Adjusted>) => Adjusted,
): Adjusted | null {
  const avoid = disliked(feedback).add(movement.toLowerCase());
  const patch: Partial<Record<Version, string>> = {};
  const replacements = new Set<string>();
  for (const version of VERSIONS) {
    const place = PLACE[version];
    const used = new Set(movesIn(workout[version]).map((m) => m.toLowerCase()));
    patch[version] = workout[version]
      .split("\n")
      .map((line) => {
        if (!LINE.test(line) || shortName(line).toLowerCase() !== movement.toLowerCase()) return line;
        const old = MOVES.find((m) => shortName(m.name).toLowerCase() === movement.toLowerCase() && m.place === place);
        const next =
          old &&
          MOVES.find(
            (m) =>
              m.place === place &&
              m.pattern === old.pattern &&
              // Without the person's setup at hand, only offer what needs nothing new.
              (!m.gear || m.gear === old.gear) &&
              (m.loads ?? []).every((part) => old.loads?.includes(part)) &&
              (!m.level || m.level === old.level) &&
              !avoid.has(shortName(m.name).toLowerCase()) &&
              !used.has(shortName(m.name).toLowerCase()),
          );
        if (!next) return line;
        replacements.add(next.name);
        return `${line.match(/^\d+\./)![0]} ${next.name}: ${next.reps}`;
      })
      .join("\n");
  }
  if (!replacements.size) return null;
  return result(`Swapped ${movement} for ${[...replacements].join(" / ")}.`, {
    ...patch,
    notes: workout.notes,
  });
}
