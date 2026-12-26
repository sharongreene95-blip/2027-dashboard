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

export type TrackItem = "weight" | "recovery" | "pain" | "period" | "photos";

export type Focus =
  | "weight_loss"
  | "strength"
  | "conditioning"
  | "hyrox"
  | "health"
  | "composition"
  | "consistency";
export type Place = "home" | "gym" | "crossfit";
export type HomeGear = "dumbbells" | "bands" | "walking_pad";
export type Level = "new" | "some" | "experienced";
export type Limit = "knees" | "back" | "shoulders" | "wrists" | "clinician";
export type NutritionFocus = "none" | "regular_meals" | "protein" | "plants" | "food_log";

/** What the coach needs to know. Carried from month to month until changed. */
export interface CoachSetup {
  places: Place[];
  gear: HomeGear[];
  /** Training days a week, including the weekly workouts in `keep`. */
  days: number;
  minutes: number;
  level: Level;
  limits: Limit[];
  limit_note: string;
  nutrition: NutritionFocus;
  /** Ids of every-week workouts, such as classes, that the plan is built around. */
  keep: string[];
}

export type MealKind = "breakfast" | "lunch" | "dinner" | "snack";
export type MealTag = "kids" | "cheap" | "protein" | "meatless" | "prep";
export interface PlannedMeal {
  id: string;
  title: string;
  kind: MealKind;
  /** A saved recipe's id, a starter idea's id, or null for just a name. */
  recipe_id: string | null;
  /** Leftovers from another meal in the plan, so there is nothing to buy. */
  leftovers: boolean;
  /** A day of the week it is for, or null for any day. Meals never have a time. */
  date: string | null;
}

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
  track_items: TrackItem[];
  meal_people: number;
  /** Foods to leave out of meal ideas. */
  meal_avoid: string[];
  /** Cook double so a second meal is already made. */
  meal_leftovers: boolean;
  /** Favor food that can be made ahead. */
  meal_prep: boolean;
  meal_macros: boolean;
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
  /** The monthly plan that wrote it, or null when the person did. */
  plan_id: string | null;
}
export interface TrainingPlan extends Base {
  month: string;
  focus: Focus;
  setup: CoachSetup;
  status: "draft" | "approved";
  /** The coach's reasoning, one sentence each. */
  notes: string[];
}
export interface WeeklyCheckIn extends Base {
  week_start: string;
  went_well: string;
  difficult: string;
  consistency: number | null;
  energy: number | null;
  recovery: number | null;
  pain: string;
  change_next: string;
}
/** Private measurements for one day. Never shown on the home screen. */
export interface BodyLog extends Base {
  date: string;
  weight_lb: number;
  recovery: number | null;
  pain: string;
  period: boolean;
  /** Where the photo is on the phone. The photo itself is never stored. */
  photo_note: string;
}
export interface Recipe extends Base {
  title: string;
  kind: MealKind;
  servings: number;
  minutes: number;
  /** One per line, such as "2 cups rice". */
  ingredients: string;
  steps: string;
  tags: MealTag[];
  /** Per serving, as entered by the person. 0 means not entered. */
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}
export interface MealPlan extends Base {
  week_start: string;
  /** Only approved meals are saved. Ideas stay on screen until then. */
  meals: PlannedMeal[];
}
export interface GroceryItem extends Base {
  name: string;
  amount: string;
  checked: boolean;
}
/** Food already in the house. */
export interface PantryItem extends Base {
  name: string;
}
export interface ImportedEvent {
  title: string;
  date: string;
  start_min: number;
  /** 0 for something that lasts all day. */
  duration_min: number;
}
/** A read-only copy of a calendar, from a file the person exported. */
export interface ImportedCalendar extends Base {
  name: string;
  imported_on: string;
  /** Repeating events are copied up to this day. */
  through: string;
  events: ImportedEvent[];
}
export type FeedbackReason = "too_hard" | "too_long" | "short_on_time" | "dislike";
/** What the person told the coach. Later plans and suggestions take it into account. */
export interface Feedback extends Base {
  topic: "workout" | "goal" | "meal";
  reason: FeedbackReason;
  /** The movement, idea or meal it is about, or the workout's name. */
  about: string;
  date: string;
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
  training_plans: TrainingPlan;
  check_ins: WeeklyCheckIn;
  body_logs: BodyLog;
  feedback: Feedback;
  recipes: Recipe;
  meal_plans: MealPlan;
  grocery_items: GroceryItem;
  pantry_items: PantryItem;
  calendars: ImportedCalendar;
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
    track_items: ["weight", "recovery", "pain", "period", "photos"],
    meal_people: 4,
    meal_avoid: [],
    meal_leftovers: false,
    meal_prep: false,
    meal_macros: false,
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
    plan_id: null,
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
  training_plans: {
    month: "",
    focus: "health",
    setup: {
      places: ["home"],
      gear: [],
      days: 3,
      minutes: 45,
      level: "some",
      limits: [],
      limit_note: "",
      nutrition: "none",
      keep: [],
    },
    status: "draft",
    notes: [],
  },
  check_ins: {
    week_start: "",
    went_well: "",
    difficult: "",
    consistency: null,
    energy: null,
    recovery: null,
    pain: "",
    change_next: "",
  },
  body_logs: { date: "", weight_lb: 0, recovery: null, pain: "", period: false, photo_note: "" },
  feedback: { topic: "workout", reason: "dislike", about: "", date: "" },
  recipes: {
    title: "",
    kind: "dinner",
    servings: 4,
    minutes: 30,
    ingredients: "",
    steps: "",
    tags: [],
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
  },
  meal_plans: { week_start: "", meals: [] },
  grocery_items: { name: "", amount: "", checked: false },
  pantry_items: { name: "" },
  calendars: { name: "", imported_on: "", through: "", events: [] },
};

export const TABLES = Object.keys(BLANK) as TableName[];

/** Fills in fields that didn't exist when the row was saved. */
export const complete = <R extends Row>(table: TableName, row: R): R => ({ ...BLANK[table], ...row });
