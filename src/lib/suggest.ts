import type { MonthlyGoal } from "@/data/schema";

/**
 * Suggestions from fixed rules. They are offered only when asked for, and stay
 * ideas until the person accepts them.
 */

export interface Tweak {
  easier: boolean;
  shorter: boolean;
  aroundKids: boolean;
  /** Goes up with "Try again". */
  round: number;
}
export const NO_TWEAK: Tweak = { easier: false, shorter: false, aroundKids: false, round: 0 };

export interface Idea {
  /** The same idea always has the same key, so a dislike is remembered. Shown in "What I remember". */
  key: string;
  title: string;
  why: string;
  minutes: number;
  /** The planner block this is about, when it is already planned. */
  event_id?: string;
}

/** Shows the next few each time, starting over when they run out. */
export function takeTurn<T>(items: T[], round: number, count = 3): T[] {
  if (items.length <= count) return items;
  const start = (round * count) % items.length;
  return [...items.slice(start), ...items.slice(0, start)].slice(0, count);
}

export type Obstacle = "time" | "forget" | "energy" | "start";
export type Rhythm = "daily" | "few" | "weekly";

/** Small habits that lead to a goal, chosen by what usually gets in the way. */
export function stepsToward(
  goal: Pick<MonthlyGoal, "title">,
  answers: { obstacle: Obstacle; minutes: number; rhythm: Rhythm },
  tweak: Tweak,
  disliked: Set<string>,
): Idea[] {
  const minutes = Math.max(5, Math.round((answers.minutes * (tweak.shorter ? 0.5 : 1) * (tweak.easier ? 0.7 : 1)) / 5) * 5);
  const often = { daily: "Most days", few: "Two or three days a week", weekly: "Once a week" }[answers.rhythm];
  const name = `“${goal.title}”`;
  const main: Idea = {
    key: "One set time",
    title: `${minutes} minutes: ${goal.title}`,
    why: `${often}, at the same time each time. Stop when the time is up, even if it’s going well.`,
    minutes,
  };
  const pools: Record<Obstacle, Idea[]> = {
    time: [
      { key: "5-minute version", title: `5-minute version: ${goal.title}`, why: "For days that fall apart. It counts.", minutes: 5 },
      { key: "Protecting the time on Sunday", title: `Block the time for ${name}`, why: "Ten minutes on Sunday to choose the days and say no to one thing.", minutes: 10 },
    ],
    forget: [
      { key: "Right after coffee", title: `After coffee: ${goal.title}`, why: "Tied to something you already do, so there’s nothing to remember.", minutes },
      { key: "Leaving things in view", title: `Put what you need for ${name} where you’ll trip over it`, why: "Two minutes the night before beats a reminder you’ll swipe away.", minutes: 5 },
    ],
    energy: [
      { key: "Using your best hour", title: `In your best hour: ${goal.title}`, why: "Use the hour you feel most awake, not what’s left at the end of the day.", minutes },
      { key: "Tired-day version", title: `Tired version: 5 minutes of ${name}`, why: "Decide now what counts when you’re worn out.", minutes: 5 },
    ],
    start: [
      { key: "Two-minute start", title: `Just begin: ${goal.title}`, why: "Two minutes of the easiest part. You’re allowed to stop after that.", minutes: 5 },
      { key: "Writing down the first step", title: `Write down the very first step for ${name}`, why: "Small enough to do in one sitting. If it feels big, cut it in half.", minutes: 10 },
    ],
  };
  const shared: Idea[] = [
    { key: "Setting things out", title: `Set out what you need for ${name}`, why: "The night before, so starting takes no decisions.", minutes: 5 },
    { key: "Telling someone", title: `Tell someone your plan for ${name}`, why: "Once a week. Being asked about it helps more than willpower.", minutes: 5 },
    { key: "Looking back weekly", title: `Look back on ${name}`, why: "Once a week: what worked, and what to drop.", minutes: 5 },
  ];
  const kids: Idea[] = [
    { key: "Two short halves", title: `Two short halves: ${goal.title}`, why: "One before the kids are up, one after bedtime. An interruption only costs you half.", minutes: Math.max(5, Math.ceil(minutes / 10) * 5) },
    { key: "With the kids", title: `With the kids: ${goal.title}`, why: "Let them join in or do their own version next to you.", minutes },
  ];
  const rest = [...(tweak.aroundKids ? kids : []), ...pools[answers.obstacle], ...shared];
  return [
    ...[main].filter((i) => !disliked.has(i.key)),
    ...takeTurn(rest.filter((i) => !disliked.has(i.key)), tweak.round, 2),
  ];
}

export type Energy = "low" | "ok" | "good";

export interface NextStepSource {
  /** Today's unfinished blocks, in order. */
  blocks: { id: string; title: string; duration_min: number; category: string }[];
  goals: Pick<MonthlyGoal, "title">[];
  milestones: { title: string }[];
  resetDue: boolean;
}

/** Up to three things worth doing now, smallest first when energy is low. */
export function nextSteps(
  source: NextStepSource,
  answers: { energy: Energy; minutes: number },
  tweak: Tweak,
  disliked: Set<string>,
): Idea[] {
  const energy: Energy = tweak.easier ? "low" : answers.energy;
  const limit = tweak.shorter ? Math.max(5, answers.minutes / 2) : answers.minutes;
  const planned: Idea[] = source.blocks
    .filter((b) => b.category === "habit" || b.category === "workout")
    .map((b) => ({
      key: b.title,
      title: b.title,
      why: b.duration_min <= limit ? "Already on your plan for today." : `Planned for ${b.duration_min} minutes. Do the first ${limit} and count it.`,
      minutes: Math.min(b.duration_min, limit),
      event_id: b.id,
    }));
  const toward: Idea[] = [...source.goals, ...source.milestones].map(({ title }) => ({
    key: `Time on “${title}”`,
    title: `${Math.min(limit, energy === "low" ? 5 : 15)} minutes on “${title}”`,
    why: energy === "low" ? "The easiest part of it. Stop when the time is up." : "One small piece. Pick it before you start.",
    minutes: Math.min(limit, energy === "low" ? 5 : 15),
  }));
  const upkeep: Idea[] = [
    ...(source.resetDue ? [{ key: "Sunday Reset", title: "Do your Sunday Reset", why: "The coming week isn’t planned yet.", minutes: 15 }] : []),
    { key: "Clearing a surface", title: "Clear one surface", why: "A quick win you can see.", minutes: 5 },
    { key: "Getting ready for tomorrow", title: "Set out what you need for tomorrow", why: "It makes the morning easier.", minutes: 10 },
    { key: "Walking outside", title: tweak.aroundKids ? "Walk outside with the kids" : "Walk outside", why: "Slow is fine. It resets your head.", minutes: 10 },
    { key: "Resting on purpose", title: "Rest, on purpose", why: "Sit down with water and no phone.", minutes: 10 },
  ];
  const byEffort = energy === "low" ? [...planned].sort((a, b) => a.minutes - b.minutes) : planned;
  const pool = [...byEffort, ...toward, ...upkeep].filter((i) => i.minutes <= limit && !disliked.has(i.key));
  return takeTurn(pool, tweak.round);
}

/** The first free stretch of a day, from a given minute, or null when there isn't one. */
export function freeStart(
  blocks: { start_min: number; duration_min: number }[],
  from: number,
  until: number,
  minutes: number,
): number | null {
  let start = Math.ceil(from / 5) * 5;
  for (const b of [...blocks].sort((a, z) => a.start_min - z.start_min)) {
    if (b.start_min + b.duration_min <= start) continue;
    if (b.start_min >= start + minutes) break;
    start = b.start_min + b.duration_min;
  }
  return start + minutes <= until ? start : null;
}
