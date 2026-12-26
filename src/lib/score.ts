import type { DailyItem, DailyLog, PlannerEvent, Preferences } from "@/data/schema";

export interface MonthScore {
  done: number;
  planned: number;
  /** 0–100, or null when there is nothing to score yet. */
  percent: number | null;
  daysCheckedIn: number;
  daysSoFar: number;
}

const DAILY: Record<
  "water" | "steps" | "food",
  (log: DailyLog, prefs: Pick<Preferences, "water_target_oz" | "steps_target">) => boolean
> = {
  water: (log, prefs) => log.water_oz >= prefs.water_target_oz,
  steps: (log, prefs) => log.steps >= prefs.steps_target,
  food: (log) => log.food_logged,
};

export const isScored = (item: DailyItem): item is keyof typeof DAILY => item in DAILY;

/**
 * Done ÷ planned, for days up to today. It counts habits and workouts on the planner,
 * plus the daily items on days with a check-in. A day without a check-in is never a
 * miss. Today's unfinished things don't count against the score yet.
 */
export function scoreMonth(
  month: string,
  today: string,
  events: PlannerEvent[],
  logs: DailyLog[],
  prefs: Pick<Preferences, "water_target_oz" | "steps_target" | "daily_items">,
): MonthScore {
  const inMonth = (date: string) => date.slice(0, 7) === month.slice(0, 7) && date <= today;
  let done = 0;
  let planned = 0;
  const count = (isDone: boolean, date: string) => {
    if (isDone) done++;
    if (isDone || date < today) planned++;
  };
  for (const e of events) {
    if (inMonth(e.date) && (e.category === "habit" || e.category === "workout")) {
      count(e.done, e.date);
    }
  }
  const checkedIn = logs.filter((l) => inMonth(l.date));
  for (const log of checkedIn) {
    for (const item of prefs.daily_items) if (isScored(item)) count(DAILY[item](log, prefs), log.date);
  }
  const daysSoFar =
    month > today
      ? 0
      : today.slice(0, 7) === month.slice(0, 7)
        ? Number(today.slice(8))
        : new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  return {
    done,
    planned,
    percent: planned ? Math.round((done / planned) * 100) : null,
    daysCheckedIn: checkedIn.length,
    daysSoFar,
  };
}
