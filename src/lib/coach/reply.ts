import type { WeeklyCheckIn } from "@/data/schema";

type Answers = Pick<WeeklyCheckIn, "consistency" | "energy" | "recovery" | "pain">;

const NOTHING = /^\s*(no|none|nope|nothing|n\/?a|-)?[.!\s]*$/i;
export const hasPain = (text: string) => !NOTHING.test(text);

/** The coach's answer to a weekly check-in: one read of the week and one instruction. */
export function coachReply({ consistency, energy, recovery }: Answers, done: number): string | null {
  if (consistency === null || energy === null || recovery === null) return null;
  const drained = Math.min(energy, recovery) <= 2;
  if (drained && consistency >= 3) {
    return "You did the work and it cost you. Next week, drop one hard session and keep the easy ones. That is training, not quitting.";
  }
  if (drained) {
    return "Low energy and a patchy week usually mean too much on the plate, not too little effort. Next week, choose two sessions and skip the rest.";
  }
  if (consistency <= 2) {
    return "You had the energy, but the sessions didn’t happen. That is a planning problem. Put two sessions on your most protected days and let the others be extras.";
  }
  if (consistency === 3) {
    return "Solid, not finished. Find the one session you miss most, and move its day or cut it to 20 minutes.";
  }
  return done
    ? "Strong week, and you recovered from it. Keep the plan as it is. Don’t add more yet."
    : "You felt consistent, but no workouts are marked done. Tick them off on the planner so your history is right.";
}
