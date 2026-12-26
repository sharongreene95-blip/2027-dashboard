import type {
  CoachSetup,
  Draft,
  Feedback,
  Focus,
  NutritionFocus,
  Place,
  WeeklyCheckIn,
} from "@/data/schema";
import { addDays, addMonths, weekStart } from "../dates";
import { type Fit, movesFor, type Pattern } from "./moves";

/**
 * Writes a month of training from fixed rules: no server and no AI service. The
 * result is always a draft for the person to approve.
 */

export const FOCUS: Record<Focus, { label: string; note: string }> = {
  weight_loss: {
    label: "Weight loss",
    note: "Strength work protects muscle and easy cardio adds movement you can recover from. Judge the month by sessions done, not the scale.",
  },
  strength: {
    label: "Strength",
    note: "Heavy, careful sets come first. Easy cardio stays easy so your legs are ready to lift.",
  },
  conditioning: {
    label: "Conditioning",
    note: "Most of it is easy on purpose. One harder session a week is enough to improve.",
  },
  hyrox: {
    label: "HYROX / performance",
    note: "Running comes first, then practice moving well on tired legs. One race-style session a week, no more.",
  },
  health: {
    label: "General health",
    note: "Two strength sessions and regular easy movement cover most of what matters.",
  },
  composition: {
    label: "Body composition",
    note: "Lifting is the priority. Eat enough to recover, and expect change over months, not weeks.",
  },
  consistency: {
    label: "Consistency",
    note: "Short sessions you will actually do. Showing up is the whole goal this month.",
  },
};

export const NUTRITION: Record<NutritionFocus, { label: string; note: string }> = {
  none: { label: "None", note: "" },
  regular_meals: { label: "Regular meals", note: "Food: eat regular meals and have something before and after hard sessions." },
  protein: { label: "Protein at each meal", note: "Food: put a protein source on the plate at each meal." },
  plants: { label: "More plants", note: "Food: add one fruit or vegetable to a meal you already eat." },
  food_log: { label: "Food log", note: "Food: a rough log is enough. If logging makes eating stressful, stop and drop it." },
};

type Session = "lower" | "upper" | "full" | "easy" | "intervals" | "race" | "mobility";

/** What to add first for each focus. */
const ORDER: Record<Focus, Session[]> = {
  weight_loss: ["full", "easy", "lower", "easy", "upper", "mobility"],
  strength: ["lower", "upper", "full", "easy", "mobility", "easy"],
  conditioning: ["easy", "intervals", "full", "easy", "mobility", "easy"],
  hyrox: ["easy", "race", "lower", "easy", "upper", "mobility"],
  health: ["full", "easy", "full", "easy", "mobility", "easy"],
  composition: ["lower", "upper", "easy", "full", "easy", "mobility"],
  consistency: ["full", "easy", "full", "easy", "mobility", "easy"],
};
const HARD: Session[] = ["lower", "upper", "full", "intervals", "race"];

const PATTERNS: Partial<Record<Session, Pattern[]>> = {
  lower: ["glutes", "hinge", "single_leg", "core"],
  upper: ["push", "pull", "push", "core"],
  full: ["squat", "pull", "hinge", "push"],
};
const TITLES: Record<Session, string> = {
  lower: "Lower body strength",
  upper: "Upper body strength",
  full: "Full body strength",
  easy: "Easy cardio",
  intervals: "Intervals",
  race: "Race practice",
  mobility: "Easy walk and mobility",
};

/** Changes asked for after seeing a draft. */
export interface Tweaks {
  easier: boolean;
  shorter: boolean;
  aroundKids: boolean;
  /** Goes up with "Try again", to choose other movements. */
  round: number;
}
export const NO_TWEAKS: Tweaks = { easier: false, shorter: false, aroundKids: false, round: 0 };

export interface PlanRequest {
  month: string;
  /** The first Monday that can still be planned. */
  from: string;
  focus: Focus;
  setup: CoachSetup;
  /** How many of the workouts in `setup.keep` are demanding, such as classes. */
  hardKept: number;
  feedback: Feedback[];
  checkIns: WeeklyCheckIn[];
  tweaks: Tweaks;
}
export type PlannedWorkout = Pick<
  Draft<"workouts">,
  "title" | "duration_min" | "notes" | "home_version" | "gym_version" | "crossfit_version"
> & { week_start: string };

/** A workout with a name like this one is easy enough to do on top of hard days. */
export const soundsEasy = (title: string) => /easy|walk|yoga|stretch|mobility|recovery|optional/i.test(title);

/** The Mondays in a month. */
export function planWeeks(month: string): string[] {
  const first = weekStart(addDays(month, 6));
  const end = addMonths(month, 1);
  return Array.from({ length: 5 }, (_, i) => addDays(first, i * 7)).filter((w) => w < end);
}

type Load = "base" | "build" | "peak" | "light";
const LOADS: Load[] = ["base", "build", "build", "peak", "light"];
const loadOf = (index: number, count: number): Load =>
  index === count - 1 ? "light" : count === 5 ? LOADS[index] : (["base", "build", "peak"] as const)[index];

export function writePlan(request: PlanRequest): { workouts: PlannedWorkout[]; notes: string[] } {
  const { month, from, focus, setup, tweaks } = request;
  const notes = [FOCUS[focus].note];
  const { minutes, easier } = learn(request, notes);

  const free = Math.max(0, setup.days - setup.keep.length);
  if (setup.keep.length) {
    notes.push(
      free
        ? "It is built around your weekly workouts and only fills the days left."
        : "Your weekly workouts already fill your training days, so there is nothing to add. That is a full plan.",
    );
  }
  // Classes count as hard days. Adding many more is how people get hurt.
  const hardLimit = setup.level === "new" || easier ? 3 : 4;
  let hard = request.hardKept;
  const sessions = setup.limits.includes("clinician")
    ? Array.from({ length: free }, () => "mobility" as Session)
    : ORDER[focus].slice(0, free).map((session) => {
        if (!HARD.includes(session)) return session;
        if (hard >= hardLimit) return "easy";
        hard++;
        return session;
      });
  if (setup.limits.includes("clinician")) {
    notes.push("Only gentle sessions until your doctor or physical therapist clears you for more.");
  }
  if (tweaks.aroundKids) {
    notes.push("Start with the home versions. Each one can be split into two halves, hours apart.");
  }
  if (NUTRITION[setup.nutrition].note) notes.push(NUTRITION[setup.nutrition].note);

  const weeks = planWeeks(month);
  if (free) notes.push("The last week is lighter so you finish the month recovered.");
  const workouts = weeks.flatMap((week, index) =>
    week < from
      ? []
      : sessions.map((session, slot) => ({
          week_start: week,
          duration_min: minutes,
          title: TITLES[session],
          ...write(session, slot, loadOf(index, weeks.length), minutes, easier, request),
        })),
  );
  return { workouts, notes };
}

const RECENT_DAYS = 60;

/** Adjusts length and effort from what the person said and how recent weeks felt. */
function learn({ focus, setup, feedback, checkIns, tweaks, from }: PlanRequest, notes: string[]) {
  const recent = feedback.filter((f) => f.topic === "workout" && f.date >= addDays(from, -RECENT_DAYS));
  const count = (reason: Feedback["reason"]) => recent.filter((f) => f.reason === reason).length;
  let minutes = focus === "consistency" ? Math.min(setup.minutes, 30) : setup.minutes;
  if (count("too_long") + count("short_on_time") >= 2) {
    minutes -= 10;
    notes.push("Sessions are 10 minutes shorter because recent ones ran long for you.");
  }
  if (tweaks.shorter) minutes -= 10;
  const last = [...checkIns]
    .filter((c) => c.week_start < from && c.week_start >= addDays(from, -28))
    .sort((a, b) => b.week_start.localeCompare(a.week_start))
    .slice(0, 2);
  const tired = last.length === 2 && last.every((c) => Math.min(c.energy ?? 5, c.recovery ?? 5) <= 2);
  if (tired) notes.push("It starts lighter because your last two check-ins showed low energy or recovery.");
  const hard = count("too_hard") >= 2;
  if (hard) notes.push("There are fewer sets because recent sessions felt too hard.");
  const disliked = feedback.some((f) => f.topic === "workout" && f.reason === "dislike");
  if (disliked) notes.push("Movements you said you dislike are left out.");
  return { minutes: Math.max(20, minutes), easier: tweaks.easier || tired || hard };
}

const VERSION = { home: "home_version", gym: "gym_version", crossfit: "crossfit_version" } as const;
export const PLACES = Object.keys(VERSION) as Place[];

type Written = Pick<PlannedWorkout, "notes" | (typeof VERSION)[Place]>;

function write(
  session: Session,
  slot: number,
  load: Load,
  minutes: number,
  easier: boolean,
  request: PlanRequest,
): Written {
  const patterns = PATTERNS[session];
  return patterns
    ? strength(patterns, slot, load, minutes, easier, request)
    : cardio(session, load, minutes, easier, request.setup);
}

const WARM_UP = "Warm up 5–8 minutes: easy walk, then 10 bridges, 10 hip hinges and 10 arm circles.";
const LEFT_IN_TANK: Record<Load, string> = {
  base: "Stop each set with 3 good reps left.",
  build: "Stop each set with 2 good reps left. Add a little weight if last week felt easy.",
  peak: "Your biggest week. Stop with 1–2 good reps left and keep every rep clean.",
  light: "A lighter week. Use last week’s weights and stop well before it gets hard.",
};

function strength(
  patterns: Pattern[],
  slot: number,
  load: Load,
  minutes: number,
  easier: boolean,
  { setup, feedback, tweaks }: PlanRequest,
): Written {
  const count = minutes < 35 ? 2 : minutes < 50 ? 3 : 4;
  const sets = easier || load === "light" ? 2 : 3;
  const extra = load === "peak" && !easier ? " Add one more set of moves 1 and 2." : "";
  const fit: Fit = { ...setup, avoid: disliked(feedback) };
  const versions = { home_version: "", gym_version: "", crossfit_version: "" };
  for (const place of setup.places) {
    const used = new Set<string>();
    const lines = patterns.slice(0, count).flatMap((pattern) => {
      const options = movesFor(place, pattern, fit).filter((m) => !used.has(m.name));
      if (!options.length) return [];
      // A second session of the same kind, or "Try again", moves on to the next choice.
      const chosen = options[(tweaks.round + (slot > 1 ? 1 : 0)) % options.length];
      used.add(chosen.name);
      return `${chosen.name}: ${chosen.reps}`;
    });
    versions[VERSION[place]] = numbered(lines);
  }
  return {
    ...versions,
    notes: `${WARM_UP}\n${sets} sets of each move.${extra} Rest 60–90 seconds.\n${LEFT_IN_TANK[load]}`,
  };
}

const numbered = (lines: string[]) => lines.map((l, i) => `${i + 1}. ${l}`).join("\n");

export const disliked = (feedback: Feedback[]) =>
  new Set(
    feedback
      .filter((f) => f.topic === "workout" && f.reason === "dislike")
      .map((f) => f.about.toLowerCase()),
  );

function cardio(
  session: Session,
  load: Load,
  minutes: number,
  easier: boolean,
  setup: CoachSetup,
): Written {
  const knees = setup.limits.includes("knees");
  const pad = setup.gear.includes("walking_pad");
  const step = { base: 0, build: 1, peak: 2, light: 0 }[load] - (easier ? 1 : 0);
  const main = minutes - 10;
  const versions = (home: string, gym: string, crossfit: string) => ({
    home_version: setup.places.includes("home") ? home : "",
    gym_version: setup.places.includes("gym") ? gym : "",
    crossfit_version: setup.places.includes("crossfit") ? crossfit : "",
  });
  const walk = pad ? "Walking pad" : "Walk outside or up and down stairs";
  const kneeNote = knees ? "\nChoose flat ground. If a knee hurts, walk or switch to a bike or rower." : "";

  if (session === "mobility") {
    return {
      notes: `Easy the whole way. You should finish feeling better than you started.\nWalk ${minutes - 10} minutes, then 10 minutes of slow hip, back and shoulder stretches.`,
      ...versions(`${walk}, easy pace.`, "Treadmill or bike, easy pace.", "Rower or bike, easy pace."),
    };
  }
  if (session === "easy") {
    const run = Math.max(1, { new: 1, some: 3, experienced: 9 }[setup.level] + step);
    const rounds = Math.max(3, Math.floor(main / (run + 1)));
    return {
      notes: `Slow enough to speak in full sentences. 5 minutes of walking before and after.\n${rounds} rounds: ${run} min easy, 1 min walk.${kneeNote}`,
      ...versions(
        `${walk}: brisk for the easy minutes, slow for the walk minutes. Or run outside.`,
        `Treadmill run${knees ? ", or bike to spare your knees" : ", bike or elliptical"}.`,
        "Run outside, row or bike.",
      ),
    };
  }
  if (session === "intervals") {
    const rounds = Math.max(4, Math.min(8, Math.floor(main / 4)) + Math.min(0, step));
    return {
      notes: `5 minutes easy before and after.\n${rounds} rounds: 1 min hard, 2 min easy. Hard means short words only, not a sprint.${kneeNote}`,
      ...versions(
        `${walk}: as brisk as you can hold for the hard minutes. Or run outside.`,
        `${knees ? "Bike or rower" : "Treadmill, bike or rower"}.`,
        "Rower, bike or ski.",
      ),
    };
  }
  const rounds = Math.max(2, Math.min(5, Math.floor(main / 9)) + Math.min(0, step));
  const lunges = knees ? "20 glute bridges" : "20 walking lunges";
  return {
    notes: `5 minutes easy before and after.\n${rounds} rounds at a pace you can repeat. Rest 1 minute between rounds.${kneeNote}`,
    ...versions(
      numbered([`3 minutes ${pad ? "brisk on the walking pad" : "of easy running or brisk walking outside"}`, lunges, "30-second heavy hold: weights or full bags", "10 squats to a chair"]),
      numbered(["3 minutes on the treadmill or bike", lunges, "40-second farmer hold", "12 light squats to a bench"]),
      numbered(["400 meter run or row", lunges, "40 meter farmer carry", "12 wall balls, or squats to a box"]),
    ),
  };
}
