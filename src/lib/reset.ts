import type {
  Habit,
  MonthlyGoal,
  PlanItem,
  PlannerEvent,
  WeeklyPlan,
  Workout,
} from "@/data/schema";
import { addDays, monthOf } from "./dates";
import type { Block } from "./planner";

/** Habits to plan for a week: those of active goals in the week's month or months. */
export function habitsForWeek(week: string, habits: Habit[], goals: MonthlyGoal[]): Habit[] {
  const months = [monthOf(week), monthOf(addDays(week, 6))];
  const active = new Set(
    goals.filter((g) => g.status === "active" && months.includes(g.month)).map((g) => g.id),
  );
  const bySort = [...habits].sort((a, b) => a.sort - b.sort);
  // The same habit carried into a new month appears once, from the newer goal.
  const seen = new Map<string, Habit>();
  for (const habit of bySort) {
    if (habit.goal_id && !active.has(habit.goal_id)) continue;
    const name = habit.title.trim().toLowerCase();
    const other = seen.get(name);
    const monthOfHabit = (h: Habit) => goals.find((g) => g.id === h.goal_id)?.month ?? "";
    if (!other || monthOfHabit(habit) > monthOfHabit(other)) seen.set(name, habit);
  }
  return [...seen.values()];
}

/** Workouts on offer for a week, whether or not they are approved yet. */
export const workoutsForWeek = (week: string, workouts: Workout[]) =>
  workouts.filter((w) => w.week_start === null || w.week_start === week);

/** Each habit's days and times from the latest earlier week that was confirmed. */
export function lastWeekTimes(
  week: string,
  plans: WeeklyPlan[],
  items: PlanItem[],
): { from: string; items: PlanItem[] } | null {
  const last = plans
    .filter((p) => p.week_start < week && p.status !== "draft")
    .sort((a, b) => b.week_start.localeCompare(a.week_start))[0];
  if (!last) return null;
  const chosen = items.filter(
    (i) =>
      i.plan_id === last.id &&
      i.kind === "habit" &&
      i.decision === "approved" &&
      i.start_min !== null,
  );
  return chosen.length ? { from: last.week_start, items: chosen } : null;
}

export type Ready = PlanItem & { start_min: number };

/** Chosen and given a time. Only these can reach the planner. */
export const isReady = (item: PlanItem): item is Ready =>
  item.decision === "approved" && item.start_min !== null;

/** The week as it would look once confirmed. */
export function previewBlocks(items: PlanItem[], events: PlannerEvent[]): Block[] {
  const ids = new Set(items.map((i) => i.id));
  const finished = new Set(events.filter((e) => e.done).map((e) => e.plan_item_id));
  return [
    // Finished blocks stay as they are, and so does everything the plan didn't make.
    ...events.filter((e) => e.done || !e.plan_item_id || !ids.has(e.plan_item_id)),
    ...items
      .filter(isReady)
      .filter((i) => !finished.has(i.id))
      .map((i) => ({ ...i, category: i.kind })),
  ];
}

export interface Commitment {
  item: Ready;
  /** The block already on the planner for this item, if any. */
  event: PlannerEvent | undefined;
}

/**
 * What confirming changes on the planner. Finished blocks are left alone, so
 * revising a week never rewrites what already happened.
 */
export function commitments(
  items: PlanItem[],
  events: PlannerEvent[],
): { save: Commitment[]; remove: PlannerEvent[] } {
  const byItem = new Map(events.filter((e) => e.plan_item_id).map((e) => [e.plan_item_id, e]));
  const save: Commitment[] = [];
  const remove: PlannerEvent[] = [];
  for (const item of items) {
    const event = byItem.get(item.id);
    if (event?.done) continue;
    if (isReady(item)) save.push({ item, event });
    else if (event) remove.push(event);
  }
  return { save, remove };
}
