import { type PlanRequest, soundsEasy, writePlan } from "@/lib/coach/plan";
import { weekStart } from "@/lib/dates";
import { stableId } from "@/lib/ids";
import { commitments, isReady } from "@/lib/reset";
import type {
  AnnualArea,
  BodyLog,
  DailyLog,
  Draft,
  Feedback,
  Habit,
  ImportedCalendar,
  MealPlan,
  MonthlyGoal,
  MonthlyReview,
  Patch,
  PlanItem,
  PlannedMeal,
  PlannerEvent,
  Preferences,
  TrainingPlan,
  WeeklyCheckIn,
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

export function saveBodyLog(store: Store, date: string, patch: Partial<Draft<"body_logs">>): BodyLog {
  return store.insert("body_logs", { ...patch, date }, stableId("body_log", date));
}

export function saveCheckIn(
  store: Store,
  week: string,
  patch: Partial<Draft<"check_ins">>,
): WeeklyCheckIn {
  return store.insert("check_ins", { ...patch, week_start: week }, stableId("check_in", week));
}

/** Remembers something the person said, for later plans and suggestions. */
export function saveFeedback(store: Store, feedback: Draft<"feedback">): Feedback {
  // Telling the coach the same thing twice in a day counts once.
  const { topic, reason, about, date } = feedback;
  return store.insert("feedback", feedback, stableId("feedback", topic, reason, about.toLowerCase(), date));
}

export function saveMeals(store: Store, week: string, meals: PlannedMeal[]): MealPlan {
  return store.insert("meal_plans", { week_start: week, meals }, stableId("meal_plan", week));
}

/** Replaces the earlier copy of a calendar with the same name. */
export function saveCalendar(store: Store, calendar: Draft<"calendars">): ImportedCalendar {
  return store.insert("calendars", calendar, stableId("calendar", calendar.name.toLowerCase()));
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

/** Edits a workout. Weeks still being planned follow along; confirmed ones stay as they are. */
export function updateWorkout(store: Store, workout: Workout, patch: Partial<Draft<"workouts">>) {
  store.update("workouts", workout.id, patch);
  const { title, duration_min } = { ...workout, ...patch };
  for (const item of store.getSnapshot().tables.plan_items) {
    if (item.workout_id !== workout.id) continue;
    if (store.find("weekly_plans", item.plan_id)?.status === "confirmed") continue;
    store.update("plan_items", item.id, { title, duration_min });
  }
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

// Fitness Coach

/**
 * Writes, or rewrites, a month's plan as a draft. Weeks before `from` are left as
 * they were. Nothing is offered in Sunday Reset as approved until `approvePlan`.
 */
export function draftPlan(store: Store, request: Omit<PlanRequest, "feedback" | "checkIns" | "hardKept">): TrainingPlan {
  const { month, from, focus, setup } = request;
  const { feedback, check_ins, workouts } = store.getSnapshot().tables;
  const hardKept = workouts.filter((w) => setup.keep.includes(w.id) && !soundsEasy(w.title)).length;
  const written = writePlan({ ...request, hardKept, feedback, checkIns: check_ins });
  const plan = store.insert(
    "training_plans",
    { month, focus, setup, notes: written.notes, status: "draft" },
    stableId("training_plan", month),
  );
  const slots = new Map<string, number>();
  const kept = new Set<string>();
  for (const workout of written.workouts) {
    const slot = slots.get(workout.week_start) ?? 0;
    slots.set(workout.week_start, slot + 1);
    const id = stableId("plan_workout", plan.id, workout.week_start, String(slot));
    store.insert("workouts", { ...workout, status: "draft", plan_id: plan.id }, id);
    kept.add(id);
  }
  for (const old of workouts) {
    if (old.plan_id === plan.id && old.week_start! >= from && !kept.has(old.id)) {
      store.remove("workouts", old.id);
    }
  }
  return plan;
}

const workoutsOf = (store: Store, plan: TrainingPlan) =>
  store.getSnapshot().tables.workouts.filter((w) => w.plan_id === plan.id);

/** Makes the plan's workouts available in Sunday Reset. Days are still chosen there. */
export function approvePlan(store: Store, plan: TrainingPlan) {
  for (const workout of workoutsOf(store, plan)) store.update("workouts", workout.id, { status: "approved" });
  store.update("training_plans", plan.id, { status: "approved" });
}

/** Removes a plan and its workouts from `from` on. Blocks on the planner stay. */
export function removePlan(store: Store, plan: TrainingPlan, from: string) {
  for (const workout of workoutsOf(store, plan)) {
    if (workout.week_start! >= from) store.remove("workouts", workout.id);
  }
  store.remove("training_plans", plan.id);
}
