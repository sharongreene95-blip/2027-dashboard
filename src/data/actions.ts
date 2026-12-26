import { weekStart } from "@/lib/dates";
import { stableId } from "@/lib/ids";
import { commitments, isReady } from "@/lib/reset";
import type {
  AnnualArea,
  DailyLog,
  Draft,
  Habit,
  MonthlyGoal,
  MonthlyReview,
  Patch,
  PlanItem,
  PlannerEvent,
  Preferences,
  WeeklyPlan,
  Workout,
} from "./schema";
import type { Store } from "./store";

/**
 * Changes that touch more than one row, or rows that exist once per day, week or
 * month. Everything else calls the store directly.
 */

const itemsOf = (store: Store, planId: string) =>
  store.getSnapshot().tables.plan_items.filter((i) => i.plan_id === planId);

export function savePreferences(store: Store, patch: Patch<"preferences">): Preferences {
  return store.insert("preferences", patch, stableId("preferences"));
}

export function saveDailyLog(store: Store, date: string, patch: Partial<Draft<"daily_logs">>): DailyLog {
  return store.insert("daily_logs", { ...patch, date }, stableId("daily_log", date));
}

export function saveMonthlyReview(
  store: Store,
  month: string,
  patch: Partial<Draft<"monthly_reviews">>,
): MonthlyReview {
  return store.insert("monthly_reviews", { ...patch, month }, stableId("monthly_review", month));
}

export function addArea(store: Store, year: number, name: string, sort: number): AnnualArea {
  return store.insert(
    "annual_areas",
    { year, name, sort },
    stableId("area", String(year), name.trim().toLowerCase()),
  );
}

// Planner

/** Edits a block. If it came from a Sunday Reset, that week's plan follows along. */
export function updateEvent(store: Store, event: PlannerEvent, patch: Partial<Draft<"events">>) {
  store.update("events", event.id, patch);
  const item = event.plan_item_id && store.find("plan_items", event.plan_item_id);
  if (!item) return;
  const { title, date, start_min, duration_min } = { ...event, ...patch };
  const plan = store.find("weekly_plans", item.plan_id);
  if (plan && weekStart(date) !== plan.week_start) {
    // Moved to another week: it now stands on its own.
    store.update("events", event.id, { plan_item_id: null });
    store.update("plan_items", item.id, { decision: "skipped" });
  } else {
    store.update("plan_items", item.id, { title, date, start_min, duration_min });
  }
}

export function removeEvent(store: Store, event: PlannerEvent) {
  store.remove("events", event.id);
  if (event.plan_item_id && store.find("plan_items", event.plan_item_id)) {
    store.update("plan_items", event.plan_item_id, { decision: "skipped" });
  }
}

export function restoreEvent(store: Store, event: PlannerEvent) {
  store.update("events", event.id, { deleted: false });
  if (event.plan_item_id && store.find("plan_items", event.plan_item_id)) {
    store.update("plan_items", event.plan_item_id, { decision: "approved" });
  }
}

// Sunday Reset

/** The week's plan, created as a draft the first time a decision is made. */
function planFor(store: Store, week: string): WeeklyPlan {
  const id = stableId("weekly_plan", week);
  const plan = store.find("weekly_plans", id);
  if (!plan) return store.insert("weekly_plans", { week_start: week }, id);
  if (plan.status === "confirmed") store.update("weekly_plans", id, { status: "revising" });
  return plan;
}

type Source =
  | { kind: "habit"; habit: Habit }
  | { kind: "workout"; workout: Workout };

/** Chooses a day for a habit or workout, or changes one already chosen. */
export function chooseItem(
  store: Store,
  week: string,
  source: Source,
  date: string,
  startMin: number | null,
): PlanItem {
  const plan = planFor(store, week);
  const of = source.kind === "habit" ? source.habit : source.workout;
  const values = {
    plan_id: plan.id,
    kind: source.kind,
    habit_id: source.kind === "habit" ? of.id : null,
    workout_id: source.kind === "workout" ? of.id : null,
    title: of.title,
    date,
    start_min: startMin,
    duration_min: of.duration_min,
    decision: "approved" as const,
  };
  // A habit has one item per day; a workout has one per week, on whichever day.
  const id = stableId("plan_item", plan.id, of.id, source.kind === "habit" ? date : "");
  const existing = store.find("plan_items", id);
  // The block for this day was moved to another day on the planner. Leave it there.
  const movedAway =
    source.kind === "habit" && existing && existing.date !== date && isReady(existing);
  return store.insert("plan_items", values, movedAway ? undefined : id);
}

export function updateItem(store: Store, item: PlanItem, patch: Partial<Draft<"plan_items">>) {
  const plan = store.find("weekly_plans", item.plan_id);
  if (plan?.status === "confirmed") {
    store.update("weekly_plans", plan.id, { status: "revising" });
  }
  store.update("plan_items", item.id, patch);
}

/** "Not this week" for a workout. */
export function skipWorkout(store: Store, week: string, workout: Workout) {
  const item = chooseItem(store, week, { kind: "workout", workout }, week, null);
  store.update("plan_items", item.id, { decision: "skipped" });
}

/** Puts the approved habits and workouts on the planner. The only way they get there. */
export function confirmWeek(store: Store, week: string) {
  const plan = planFor(store, week);
  const { save, remove } = commitments(
    itemsOf(store, plan.id),
    store.getSnapshot().tables.events,
  );
  for (const { item, event } of save) {
    const { title, date, start_min, duration_min } = item;
    const values = { title, date, start_min, duration_min };
    store.insert(
      "events",
      { ...values, category: item.kind, plan_item_id: item.id },
      event?.id ?? stableId("event", item.id),
    );
  }
  for (const event of remove) store.remove("events", event.id);
  store.update("weekly_plans", plan.id, { status: "confirmed" });
}

/** Drops unconfirmed changes and goes back to what is on the planner. */
export function undoRevision(store: Store, plan: WeeklyPlan) {
  const events = store.getSnapshot().tables.events;
  for (const item of itemsOf(store, plan.id)) {
    const event = events.find((e) => e.plan_item_id === item.id);
    if (event) {
      const { title, date, start_min, duration_min } = event;
      store.update("plan_items", item.id, {
        title,
        date,
        start_min,
        duration_min,
        decision: "approved",
      });
    } else {
      store.update("plan_items", item.id, { decision: "skipped" });
    }
  }
  store.update("weekly_plans", plan.id, { status: "confirmed" });
}

// Goals

/** Copies a goal and its habits into another month as a fresh start. */
export function carryGoal(store: Store, goal: MonthlyGoal, month: string): MonthlyGoal {
  const { area_id, title, parts, outcome, details, sort } = goal;
  const copy = store.insert("monthly_goals", {
    area_id,
    month,
    title,
    parts,
    outcome,
    details,
    sort,
    measurements: goal.measurements.map((m) => ({ ...m, current: "" })),
    questions: goal.questions.map((q) => ({ ...q, answer: "" })),
  });
  for (const habit of store.getSnapshot().tables.habits.filter((h) => h.goal_id === goal.id)) {
    const { title: name, duration_min, hint, sort: order } = habit;
    store.insert("habits", { goal_id: copy.id, title: name, duration_min, hint, sort: order });
  }
  return copy;
}

/** Deletes a goal and its habits. Blocks already on the planner stay. */
export function removeGoal(store: Store, goal: MonthlyGoal) {
  for (const habit of store.getSnapshot().tables.habits) {
    if (habit.goal_id === goal.id) store.remove("habits", habit.id);
  }
  store.remove("monthly_goals", goal.id);
}
