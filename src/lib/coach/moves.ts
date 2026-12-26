import type { HomeGear, Limit, Level, Place } from "@/data/schema";

export type Pattern = "squat" | "hinge" | "glutes" | "single_leg" | "push" | "pull" | "core";

export interface Move {
  name: string;
  /** Sets are added by the plan, so this is only the reps or time. */
  reps: string;
  place: Place;
  pattern: Pattern;
  gear?: HomeGear;
  /** Body parts it loads enough to leave out when they are a limitation. */
  loads?: Limit[];
  level?: Level;
}

const move = (
  place: Place,
  pattern: Pattern,
  name: string,
  reps: string,
  more: Pick<Move, "gear" | "loads" | "level"> = {},
): Move => ({ place, pattern, name, reps, ...more });

/** Best choices first. A plan takes the first ones that fit the person. */
export const MOVES: Move[] = [
  move("home", "squat", "Goblet squat", "10–12 reps", { gear: "dumbbells", loads: ["knees"] }),
  move("home", "squat", "Slow squat to a chair", "12–15 reps"),
  move("home", "squat", "Wall sit", "30–45 seconds", { loads: ["knees"] }),
  move("home", "hinge", "Dumbbell Romanian deadlift", "10–12 reps, 3 seconds down", { gear: "dumbbells", loads: ["back"] }),
  move("home", "hinge", "Banded good morning", "15 reps", { gear: "bands", loads: ["back"] }),
  move("home", "hinge", "Sliding hamstring curl, heels on a towel", "8–10 reps"),
  move("home", "hinge", "Hamstring bridge, heels far out", "12–15 reps"),
  move("home", "glutes", "Dumbbell hip thrust, shoulders on the couch", "12–15 reps", { gear: "dumbbells" }),
  move("home", "glutes", "Single-leg hip thrust, shoulders on the couch", "10–12 per side"),
  move("home", "glutes", "Glute bridge", "15–20 reps, 2-second squeeze"),
  move("home", "glutes", "Side-lying leg raise", "15–20 per side"),
  move("home", "single_leg", "Dumbbell step-up on a sturdy stair", "10 per side", { gear: "dumbbells", loads: ["knees"] }),
  move("home", "single_leg", "Reverse lunge", "10 per side", { loads: ["knees"] }),
  move("home", "single_leg", "Single-leg deadlift to a wall touch", "10 per side"),
  move("home", "single_leg", "Low step-up", "12 per side"),
  move("home", "push", "Dumbbell floor press", "10–12 reps", { gear: "dumbbells" }),
  move("home", "push", "Push-up, hands raised if needed", "8–12 reps", { loads: ["wrists", "shoulders"] }),
  move("home", "push", "Wall push-up", "15–20 reps"),
  move("home", "pull", "One-arm dumbbell row", "10–12 per side", { gear: "dumbbells" }),
  move("home", "pull", "Band row", "15 reps", { gear: "bands" }),
  move("home", "pull", "Face-down back squeeze", "12–15 reps"),
  move("home", "pull", "Towel row in a doorframe", "10–12 reps"),
  move("home", "core", "Dead bug", "8 per side"),
  move("home", "core", "Side plank", "20–30 seconds per side", { loads: ["shoulders"] }),
  move("home", "core", "Suitcase hold", "30 seconds per side", { gear: "dumbbells" }),
  move("home", "core", "Bird dog", "8 per side", { loads: ["wrists"] }),
  move("home", "core", "Heel taps on your back", "10 per side"),

  move("gym", "squat", "Leg press", "10–12 reps", { loads: ["knees"] }),
  move("gym", "squat", "Smith machine box squat", "8–10 reps", { loads: ["back"] }),
  move("gym", "squat", "Dumbbell squat to a bench", "10–12 reps"),
  move("gym", "hinge", "Dumbbell Romanian deadlift", "8–10 reps", { loads: ["back"] }),
  move("gym", "hinge", "Seated leg curl", "10–12 reps"),
  move("gym", "hinge", "Cable pull-through", "12–15 reps"),
  move("gym", "glutes", "Smith machine hip thrust", "8–12 reps"),
  move("gym", "glutes", "Cable kickback", "12–15 per side"),
  move("gym", "glutes", "Hip abduction machine", "15–20 reps"),
  move("gym", "single_leg", "Dumbbell step-up", "10 per side", { loads: ["knees"] }),
  move("gym", "single_leg", "Split squat, holding a rack", "8–10 per side", { loads: ["knees"] }),
  move("gym", "single_leg", "Single-leg press, partial depth", "10 per side"),
  move("gym", "push", "Chest press machine", "8–12 reps"),
  move("gym", "push", "Incline dumbbell press", "8–10 reps", { loads: ["shoulders"] }),
  move("gym", "push", "Cable chest press", "12 reps"),
  move("gym", "pull", "Lat pulldown", "8–12 reps", { loads: ["shoulders"] }),
  move("gym", "pull", "Seated cable row", "10–12 reps"),
  move("gym", "pull", "Chest-supported dumbbell row", "10 reps"),
  move("gym", "core", "Cable press-out", "10 per side"),
  move("gym", "core", "Dead bug", "8 per side"),
  move("gym", "core", "Farmer hold", "30–40 seconds"),
  move("gym", "core", "Forearm plank", "30–40 seconds", { loads: ["shoulders"] }),

  move("crossfit", "squat", "Barbell back squat", "5–8 reps", { loads: ["back", "knees"], level: "some" }),
  move("crossfit", "squat", "Barbell box squat", "6–8 reps", { loads: ["back"], level: "some" }),
  move("crossfit", "squat", "Goblet squat to a box", "10–12 reps"),
  move("crossfit", "hinge", "Barbell Romanian deadlift", "6–8 reps", { loads: ["back"], level: "some" }),
  move("crossfit", "hinge", "Trap bar or raised deadlift", "6–8 reps", { loads: ["back"] }),
  move("crossfit", "hinge", "Kettlebell deadlift", "10 reps", { loads: ["back"] }),
  move("crossfit", "hinge", "Banded hamstring curl", "15 reps"),
  move("crossfit", "glutes", "Barbell hip thrust", "8–10 reps"),
  move("crossfit", "glutes", "Banded lateral walk", "12 steps each way"),
  move("crossfit", "glutes", "Single-leg hip thrust on a bench", "10 per side"),
  move("crossfit", "single_leg", "Dumbbell box step-up", "10 per side", { loads: ["knees"] }),
  move("crossfit", "single_leg", "Barbell reverse lunge", "8 per side", { loads: ["knees", "back"], level: "some" }),
  move("crossfit", "single_leg", "Kettlebell single-leg deadlift", "8 per side"),
  move("crossfit", "push", "Barbell bench press", "6–8 reps", { loads: ["shoulders"], level: "some" }),
  move("crossfit", "push", "Barbell strict press", "6–8 reps", { loads: ["shoulders", "back"], level: "some" }),
  move("crossfit", "push", "Dumbbell floor press", "10 reps"),
  move("crossfit", "pull", "Barbell row", "8 reps", { loads: ["back"], level: "some" }),
  move("crossfit", "pull", "Ring row", "8–12 reps"),
  move("crossfit", "pull", "Kettlebell row, hand on a bench", "10 per side"),
  move("crossfit", "core", "Farmer carry", "40 meters"),
  move("crossfit", "core", "Hollow hold", "20–30 seconds", { loads: ["back"] }),
  move("crossfit", "core", "Dead bug", "8 per side"),
];

/** "Side plank" from "1. Side plank, knees down: 20 seconds". Feedback is kept under this name. */
export const shortName = (line: string) => line.replace(/^\d+\.\s*/, "").split(/[:,(;]/)[0].trim();

const isAvoided = (name: string, avoid: Set<string>) =>
  [...avoid].some((a) => name.toLowerCase().startsWith(a));

const LEVELS: Level[] = ["new", "some", "experienced"];

export interface Fit {
  gear: HomeGear[];
  level: Level;
  limits: Limit[];
  /** Lowercase short names of movements the person doesn't want. */
  avoid: Set<string>;
}

export function movesFor(place: Place, pattern: Pattern, fit: Fit): Move[] {
  return MOVES.filter(
    (m) =>
      m.place === place &&
      m.pattern === pattern &&
      (!m.gear || fit.gear.includes(m.gear)) &&
      LEVELS.indexOf(m.level ?? "new") <= LEVELS.indexOf(fit.level) &&
      !m.loads?.some((part) => fit.limits.includes(part)) &&
      !isAvoided(m.name, fit.avoid),
  );
}
