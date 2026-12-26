import type { BodyLog, DailyLog, PlannerEvent, WeeklyCheckIn } from "@/data/schema";
import { addDays, weekStart } from "./dates";

export type Measure = "workouts" | "steps" | "water" | "food" | "energy" | "recovery" | "weight";

export const MEASURES: Record<Measure, { label: string; unit: string; form: "bar" | "line" }> = {
  workouts: { label: "Workouts", unit: "done each week", form: "bar" },
  steps: { label: "Steps", unit: "average on days you logged", form: "bar" },
  water: { label: "Water", unit: "oz, average on days you logged", form: "bar" },
  food: { label: "Food log", unit: "days logged each week", form: "bar" },
  energy: { label: "Energy", unit: "out of 5", form: "line" },
  recovery: { label: "Recovery", unit: "out of 5", form: "line" },
  weight: { label: "Weight", unit: "lb, weekly average", form: "line" },
};

export interface Point {
  week: string;
  /** Null when nothing was logged that week. A gap isn't a zero. */
  value: number | null;
}

interface Sources {
  events: PlannerEvent[];
  daily_logs: DailyLog[];
  body_logs: BodyLog[];
  check_ins: WeeklyCheckIn[];
}

const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const rounded = (value: number | null, to = 1) => value && Math.round(value * to) / to;

export const WEEKS_SHOWN = 8;

export function weekly(measure: Measure, today: string, data: Sources): Point[] {
  const last = weekStart(today);
  return Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const week = addDays(last, (i - WEEKS_SHOWN + 1) * 7);
    const inWeek = (row: { date: string }) => weekStart(row.date) === week;
    const logs = data.daily_logs.filter(inWeek);
    const body = data.body_logs.filter(inWeek);
    const checkIn = data.check_ins.find((c) => c.week_start === week);
    const positive = (values: (number | null | undefined)[]) =>
      average(values.filter((v): v is number => !!v));
    const values: Record<Measure, () => number | null> = {
      workouts: () => {
        const planned = data.events.filter((e) => e.category === "workout" && inWeek(e));
        return planned.length ? planned.filter((e) => e.done).length : null;
      },
      steps: () => rounded(positive(logs.map((l) => l.steps))),
      water: () => rounded(positive(logs.map((l) => l.water_oz))),
      food: () => (logs.length ? logs.filter((l) => l.food_logged).length : null),
      energy: () => rounded(positive([checkIn?.energy, ...logs.map((l) => l.energy)]), 10),
      recovery: () => rounded(positive([checkIn?.recovery, ...body.map((b) => b.recovery)]), 10),
      weight: () => rounded(positive(body.map((b) => b.weight_lb)), 10),
    };
    return { week, value: values[measure]() };
  });
}

/** First days of each logged period, newest first. Days up to two apart are one period. */
export function periodStarts(logs: BodyLog[]): string[] {
  const days = logs.filter((l) => l.period).map((l) => l.date).sort();
  return days.filter((d, i) => i === 0 || days[i - 1] < addDays(d, -2)).reverse();
}
