/** Row types and blank values for every table. */

interface Base {
  id: string;
  deleted: boolean;
  /** Goes up by one each time a change is synced. 0 means never synced. */
  version: number;
  /** Set once, on the device that created the row. */
  created_at: string;
}

export type DailyItem = "water" | "steps" | "food" | "energy" | "note";
export type GoalPart = "outcome" | "habits" | "progress" | "measurements" | "questions" | "details";
export type GoalStatus = "active" | "paused" | "complete";
export type Category = "personal" | "family" | "other" | "habit" | "workout";

export interface Measurement {
  id: string;
  label: string;
  target: string;
  current: string;
}
export interface Question {
  id: string;
  question: string;
  answer: string;
}

export interface Preferences extends Base {
  day_start: number;
  day_end: number;
  evening_min: number;
  water_target_oz: number;
  water_step_oz: number;
  steps_target: number;
  daily_items: DailyItem[];
}
export interface AnnualArea extends Base {
  year: number;
  name: string;
  vision: string;
  sort: number;
}
export interface MonthlyGoal extends Base {
  area_id: string;
  month: string;
  title: string;
  status: GoalStatus;
  parts: GoalPart[];
  outcome: string;
  progress: number;
  measurements: Measurement[];
  questions: Question[];
  details: string;
  sort: number;
}
export interface Milestone extends Base {
  area_id: string;
  month: string;
  title: string;
  status: "draft" | "active" | "done";
}
export interface Habit extends Base {
  goal_id: string | null;
  title: string;
  duration_min: number;
  hint: string;
  sort: number;
}
export interface Workout extends Base {
  title: string;
  duration_min: number;
  /** Monday of the one week it is for, or null to offer it every week. */
  week_start: string | null;
  notes: string;
  home_version: string;
  gym_version: string;
  crossfit_version: string;
  status: "draft" | "approved";
}
export interface WeeklyPlan extends Base {
  week_start: string;
  status: "draft" | "confirmed" | "revising";
}
export interface PlanItem extends Base {
  plan_id: string;
  kind: "habit" | "workout";
  habit_id: string | null;
  workout_id: string | null;
  title: string;
  date: string;
  start_min: number | null;
  duration_min: number;
  decision: "approved" | "skipped";
}
export interface PlannerEvent extends Base {
  title: string;
  category: Category;
  date: string;
  start_min: number;
  duration_min: number;
  notes: string;
  done: boolean;
  plan_item_id: string | null;
}
export interface DailyLog extends Base {
  date: string;
  water_oz: number;
  steps: number;
  food_logged: boolean;
  energy: number | null;
  note: string;
}
export interface MonthlyReview extends Base {
  month: string;
  rating: number | null;
  went_well: string;
  change_next: string;
}

export interface Tables {
  preferences: Preferences;
  annual_areas: AnnualArea;
  monthly_goals: MonthlyGoal;
  milestones: Milestone;
  habits: Habit;
  workouts: Workout;
  weekly_plans: WeeklyPlan;
  plan_items: PlanItem;
  events: PlannerEvent;
  daily_logs: DailyLog;
  monthly_reviews: MonthlyReview;
}
export type TableName = keyof Tables;
export type Row = Tables[TableName];

export type Draft<T extends TableName> = Omit<Tables[T], keyof Base>;
export type Patch<T extends TableName> = Partial<Draft<T> & { deleted: boolean }>;

/** Blank values per table. */
export const BLANK: { [T in TableName]: Draft<T> } = {
  preferences: {
    day_start: 300,
    day_end: 1320,
    evening_min: 1200,
    water_target_oz: 100,
    water_step_oz: 20,
    steps_target: 8000,
    daily_items: ["water", "steps", "food"],
  },
  annual_areas: { year: 0, name: "", vision: "", sort: 0 },
  monthly_goals: {
    area_id: "",
    month: "",
    title: "",
    status: "active",
    parts: [],
    outcome: "",
    progress: 0,
    measurements: [],
    questions: [],
    details: "",
    sort: 0,
  },
  milestones: { area_id: "", month: "", title: "", status: "active" },
  habits: { goal_id: null, title: "", duration_min: 20, hint: "", sort: 0 },
  workouts: {
    title: "",
    duration_min: 45,
    week_start: null,
    notes: "",
    home_version: "",
    gym_version: "",
    crossfit_version: "",
    status: "draft",
  },
  weekly_plans: { week_start: "", status: "draft" },
  plan_items: {
    plan_id: "",
    kind: "habit",
    habit_id: null,
    workout_id: null,
    title: "",
    date: "",
    start_min: null,
    duration_min: 20,
    decision: "approved",
  },
  events: {
    title: "",
    category: "personal",
    date: "",
    start_min: 0,
    duration_min: 60,
    notes: "",
    done: false,
    plan_item_id: null,
  },
  daily_logs: { date: "", water_oz: 0, steps: 0, food_logged: false, energy: null, note: "" },
  monthly_reviews: { month: "", rating: null, went_well: "", change_next: "" },
};

export const TABLES = Object.keys(BLANK) as TableName[];
