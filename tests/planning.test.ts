import { describe, expect, it } from "vitest";
import { chooseItem, confirmWeek, removeEvent, restoreEvent, saveDailyLog, skipWorkout, undoRevision, updateEvent } from "@/data/actions";
import { BLANK } from "@/data/schema";
import { Store } from "@/data/store";
import { addDays, addMonths, resetWeek, timeLabel, weekDays, weekStart } from "@/lib/dates";
import { stableId } from "@/lib/ids";
import { findConflicts, isFullDay, placeBlocks, simplifyIdeas } from "@/lib/planner";
import { habitsForWeek, lastWeekTimes, previewBlocks } from "@/lib/reset";
import { scoreMonth } from "@/lib/score";

const WEEK = "2027-01-04";
const block = (id: string, start_min: number, duration_min: number, category = "personal", date = WEEK) => ({
  id, title: id, category, date, start_min, duration_min,
});

describe("dates", () => {
  it("starts weeks on Monday", () => {
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart(WEEK)).toBe(WEEK);
    expect(weekDays(WEEK)[6]).toBe("2027-01-10");
  });
  it("crosses years and daylight saving changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-13", 2)).toBe("2027-03-15");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
  });
  it("plans the coming week from Friday on", () => {
    expect(resetWeek("2026-12-24")).toBe("2026-12-21");
    expect(resetWeek("2026-12-25")).toBe("2026-12-28");
    expect(resetWeek("2026-12-27")).toBe("2026-12-28");
    expect(resetWeek("2026-12-28")).toBe("2026-12-28");
  });
  it("labels times", () => {
    expect([0, 360, 720, 1230].map(timeLabel)).toEqual(["12:00 AM", "6:00 AM", "12:00 PM", "8:30 PM"]);
  });
});

it("makes stable ids that are valid and distinct", () => {
  const ids = Array.from({ length: 2000 }, (_, i) => stableId("daily_log", String(i)));
  expect(new Set(ids).size).toBe(2000);
  expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(stableId("a", "bc")).not.toBe(stableId("ab", "c"));
});

describe("planner layout", () => {
  it("puts overlapping blocks side by side and reuses lanes", () => {
    const placed = placeBlocks([block("a", 540, 120), block("b", 560, 30), block("c", 600, 30), block("d", 720, 30)]);
    expect(placed.map((p) => [p.block.id, p.lane, p.lanes])).toEqual([
      ["a", 0, 2], ["b", 1, 2], ["c", 1, 2], ["d", 0, 1],
    ]);
  });
  it("finds overlaps, but not habits done together or back to back", () => {
    const found = findConflicts([
      block("walk", 360, 20, "habit"), block("reading", 360, 20, "habit"),
      block("gym", 540, 60, "workout"), block("dentist", 570, 30), block("lunch", 600, 60),
    ]);
    expect(found.map((p) => p.map((b) => b.id))).toEqual([["gym", "dentist"]]);
  });
  it("only ever offers to drop habits and workouts", () => {
    const day = [
      block("dentist", 540, 60), block("recital", 560, 60, "family"),
      ...[0, 1, 2, 3].map((i) => block(`errand${i}`, 700 + i * 60, 30)),
    ];
    expect(isFullDay(day)).toBe(true);
    expect(simplifyIdeas(day)).toEqual([]);
    expect(simplifyIdeas([...day, block("gym", 550, 45, "workout")])[0]).toMatchObject({ id: "gym" });
  });
});

function planned() {
  const store = new Store(null);
  const habit = store.insert("habits", { title: "Morning walk" });
  const workout = store.insert("workouts", { title: "Easy run", duration_min: 45, status: "approved" });
  return { store, habit, workout, events: () => store.getSnapshot().tables.events };
}

describe("Sunday Reset", () => {
  it("puts nothing on the planner until the week is confirmed", () => {
    const { store, habit, workout, events } = planned();
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    chooseItem(store, WEEK, { kind: "workout", workout }, "2027-01-06", 1020);
    chooseItem(store, WEEK, { kind: "habit", habit }, "2027-01-05", null);
    expect(events()).toEqual([]);
    confirmWeek(store, WEEK);
    expect(events().map((e) => [e.title, e.date, e.start_min]).sort()).toEqual([
      ["Easy run", "2027-01-06", 1020], ["Morning walk", WEEK, 360],
    ]);
    expect(store.getSnapshot().tables.weekly_plans[0].status).toBe("confirmed");
  });

  it("revises a confirmed week without duplicates or changing what is done", () => {
    const { store, habit, workout, events } = planned();
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    chooseItem(store, WEEK, { kind: "workout", workout }, "2027-01-06", 1020);
    confirmWeek(store, WEEK);
    store.update("events", events().find((e) => e.category === "habit")!.id, { done: true });
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 1200);
    chooseItem(store, WEEK, { kind: "workout", workout }, "2027-01-08", 600);
    expect(store.getSnapshot().tables.weekly_plans[0].status).toBe("revising");
    expect(events().find((e) => e.category === "workout")!.date).toBe("2027-01-06");
    confirmWeek(store, WEEK);
    expect(events()).toHaveLength(2);
    expect(events().find((e) => e.category === "habit")!.start_min).toBe(360);
    expect(events().find((e) => e.category === "workout")).toMatchObject({ date: "2027-01-08", start_min: 600 });
    skipWorkout(store, WEEK, workout);
    confirmWeek(store, WEEK);
    expect(events()).toHaveLength(1);
  });

  it("follows changes made on the planner, and can undo a revision", () => {
    const { store, habit, workout, events } = planned();
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    chooseItem(store, WEEK, { kind: "workout", workout }, "2027-01-06", 1020);
    confirmWeek(store, WEEK);
    const run = events().find((e) => e.category === "workout")!;
    updateEvent(store, run, { start_min: 900 });
    const item = store.find("plan_items", run.plan_item_id!)!;
    expect(item.start_min).toBe(900);
    skipWorkout(store, WEEK, workout);
    undoRevision(store, store.getSnapshot().tables.weekly_plans[0]);
    expect(store.find("plan_items", item.id)).toMatchObject({ decision: "approved", start_min: 900 });
    expect(events()).toHaveLength(2);
  });

  it("doesn't bring back something removed from the planner, unless restored", () => {
    const { store, habit, events } = planned();
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    confirmWeek(store, WEEK);
    const [walk] = events();
    removeEvent(store, walk);
    confirmWeek(store, WEEK);
    expect(events()).toEqual([]);
    restoreEvent(store, walk);
    expect(events()).toHaveLength(1);
  });

  it("lets go of a block moved to another week", () => {
    const { store, workout, events } = planned();
    chooseItem(store, WEEK, { kind: "workout", workout }, "2027-01-06", 1020);
    confirmWeek(store, WEEK);
    updateEvent(store, events()[0], { date: "2027-01-12" });
    confirmWeek(store, WEEK);
    expect(events().map((e) => e.date)).toEqual(["2027-01-12"]);
  });

  it("keeps a moved habit when its old day is chosen again", () => {
    const { store, habit, events } = planned();
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    confirmWeek(store, WEEK);
    updateEvent(store, events()[0], { date: "2027-01-05" });
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 400);
    confirmWeek(store, WEEK);
    expect(events().map((e) => e.date).sort()).toEqual([WEEK, "2027-01-05"]);
  });

  it("previews exactly what confirming will do", () => {
    const { store, habit, workout, events } = planned();
    store.insert("events", { ...BLANK.events, title: "Dentist", date: WEEK, start_min: 540 });
    chooseItem(store, WEEK, { kind: "habit", habit }, WEEK, 360);
    chooseItem(store, WEEK, { kind: "workout", workout }, WEEK, 560);
    const t = store.getSnapshot().tables;
    const preview = previewBlocks(t.plan_items, t.events).map((b) => [b.title, b.start_min]).sort();
    confirmWeek(store, WEEK);
    expect(events().map((e) => [e.title, e.start_min]).sort()).toEqual(preview);
  });

  it("offers active goals' habits once, and last week's times", () => {
    const { store } = planned();
    const area = store.insert("annual_areas", { year: 2027, name: "Area" });
    const goal = (month: string, status: "active" | "paused" = "active") =>
      store.insert("monthly_goals", { area_id: area.id, month, title: "G", status });
    const [jan, feb, paused] = [goal("2027-01-01"), goal("2027-02-01"), goal("2027-02-01", "paused")];
    store.insert("habits", { title: "Reading", goal_id: jan.id });
    const newer = store.insert("habits", { title: "reading ", goal_id: feb.id });
    store.insert("habits", { title: "Paused habit", goal_id: paused.id });
    const t = store.getSnapshot().tables;
    expect(habitsForWeek("2027-02-01", t.habits, t.monthly_goals).map((h) => h.title)).toEqual(["Morning walk", "reading "]);
    expect(habitsForWeek("2027-02-22", t.habits, t.monthly_goals)[1].id).toBe(newer.id);
    chooseItem(store, "2027-01-25", { kind: "habit", habit: newer }, "2027-01-25", 360);
    const read = () => lastWeekTimes("2027-02-01", store.getSnapshot().tables.weekly_plans, store.getSnapshot().tables.plan_items);
    expect(read()).toBeNull();
    confirmWeek(store, "2027-01-25");
    expect(read()!.items).toHaveLength(1);
  });
});

describe("month score", () => {
  const prefs = BLANK.preferences;
  it("never counts days without a check-in, or today's unfinished things", () => {
    const store = new Store(null);
    const add = (date: string, done: boolean, category: "habit" | "personal" = "habit") =>
      store.insert("events", { title: "x", category, date, done, start_min: 360 });
    add("2027-01-04", true); add("2027-01-05", false); add("2027-01-06", false); add("2027-01-07", false);
    add("2027-01-04", false, "personal");
    saveDailyLog(store, "2027-01-04", { water_oz: 100, steps: 8200, food_logged: false });
    const t = store.getSnapshot().tables;
    const score = scoreMonth("2027-01-01", "2027-01-06", t.events, t.daily_logs, prefs);
    expect(score).toEqual({ done: 3, planned: 5, percent: 60, daysCheckedIn: 1, daysSoFar: 6 });
  });
  it("has no score before anything happens", () => {
    expect(scoreMonth("2027-01-01", "2026-12-26", [], [], prefs)).toMatchObject({ percent: null, daysSoFar: 0 });
    expect(scoreMonth("2027-01-01", "2027-02-05", [], [], prefs).daysSoFar).toBe(31);
  });
});
