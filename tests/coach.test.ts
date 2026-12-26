import { describe, expect, it } from "vitest";
import { approvePlan, chooseItem, draftPlan, saveBodyLog, saveCheckIn, saveDailyLog, saveFeedback, updateWorkout } from "@/data/actions";
import { type CoachSetup, type Focus, type Feedback } from "@/data/schema";
import { Store } from "@/data/store";
import { adjust, movementsOf } from "@/lib/coach/adjust";
import { MOVES } from "@/lib/coach/moves";
import { FOCUS, NO_TWEAKS, planWeeks, writePlan } from "@/lib/coach/plan";
import { coachReply, hasPain } from "@/lib/coach/reply";
import { periodStarts, weekly } from "@/lib/progress";
import { freeStart, nextSteps, NO_TWEAK, stepsToward } from "@/lib/suggest";
import { FakeRemote } from "./fake-remote";

const JAN = "2027-01-01";
const setup: CoachSetup = {
  places: ["home", "gym", "crossfit"], gear: [], days: 3, minutes: 50, level: "some",
  limits: [], limit_note: "", nutrition: "none", keep: [],
};
const write = (more: Partial<CoachSetup> = {}, focus: Focus = "strength", feedback: Feedback[] = [], tweaks = NO_TWEAKS, hardKept = 0) =>
  writePlan({ month: JAN, from: "2027-01-04", focus, setup: { ...setup, ...more }, hardKept, feedback, checkIns: [], tweaks });
const text = (plan: ReturnType<typeof write>) => plan.workouts.map((w) => [w.home_version, w.gym_version, w.crossfit_version, w.notes].join("\n")).join("\n");
const said = (reason: Feedback["reason"], about = "x", date = "2027-01-02"): Feedback => ({
  id: about + reason + date, deleted: false, version: 0, created_at: "", topic: "workout", reason, about, date,
});

describe("monthly plan", () => {
  it("covers each week of the month once, with versions for each place", () => {
    expect(planWeeks(JAN)).toEqual(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]);
    expect(planWeeks("2027-03-01")).toHaveLength(5);
    for (const focus of Object.keys(FOCUS) as Focus[]) {
      const { workouts } = write({}, focus);
      expect(workouts).toHaveLength(12);
      for (const w of workouts) {
        expect(w.home_version && w.gym_version && w.crossfit_version, `${focus} ${w.title}`).toBeTruthy();
        expect(w.duration_min).toBeLessThanOrEqual(50);
      }
    }
  });

  it("only uses the gear, places and movements that fit", () => {
    const plan = write({ limits: ["knees", "back", "shoulders", "wrists"], level: "new", places: ["home"] });
    const names = MOVES.filter((m) => m.place === "home" && (m.gear || m.loads)).map((m) => m.name);
    for (const name of names) expect(text(plan)).not.toContain(name);
    expect(plan.workouts.every((w) => !w.gym_version && !w.crossfit_version && w.home_version)).toBe(true);
    // Strength days still have something to do.
    expect(plan.workouts[0].home_version.split("\n").length).toBeGreaterThanOrEqual(3);
  });

  it("builds around classes and doesn't pile on hard days", () => {
    const { workouts } = write({ days: 5, keep: ["a", "b", "c"] }, "strength", [], NO_TWEAKS, 3);
    expect(workouts.filter((w) => w.week_start === "2027-01-04").map((w) => w.title)).toEqual(["Lower body strength", "Easy cardio"]);
    const full = write({ days: 3, keep: ["a", "b", "c"] }, "strength", [], NO_TWEAKS, 3);
    expect(full.workouts).toEqual([]);
    expect(full.notes.join()).toContain("nothing to add");
  });

  it("stays gentle until a doctor clears it", () => {
    const { workouts, notes } = write({ limits: ["clinician"] }, "hyrox");
    expect(new Set(workouts.map((w) => w.title))).toEqual(new Set(["Easy walk and mobility"]));
    expect(notes.join()).toContain("doctor");
  });

  it("learns from feedback and check-ins, and says so", () => {
    const first = movementsOf({ ...write().workouts[0] } as never)[0];
    const after = write({}, "strength", [said("dislike", first), said("too_long", "a"), said("too_long", "b")]);
    expect(text(after)).not.toContain(first);
    expect(after.workouts[0].duration_min).toBe(40);
    expect(after.notes.join()).toMatch(/10 minutes shorter/);
    expect(text(write({}, "strength", [said("too_hard", "a"), said("too_hard", "b")]))).toContain("2 sets of each move");
  });

  it("ends lighter, and changes with 'Try again'", () => {
    const { workouts } = write();
    expect(workouts.at(-3)!.notes).toContain("lighter week");
    expect(text(write({}, "strength", [], { ...NO_TWEAKS, round: 1 }))).not.toBe(text(write()));
  });
});

describe("plan drafts", () => {
  const request = { month: JAN, from: "2027-01-04", focus: "strength" as Focus, setup, tweaks: NO_TWEAKS };
  it("stay drafts until approved, and rewriting leaves no leftovers", () => {
    const store = new Store(null);
    const read = () => store.getSnapshot().tables.workouts;
    draftPlan(store, { ...request, setup: { ...setup, days: 4 } });
    expect(read()).toHaveLength(16);
    const plan = draftPlan(store, request);
    expect(read()).toHaveLength(12);
    expect(read().every((w) => w.status === "draft")).toBe(true);
    approvePlan(store, plan);
    expect(read().every((w) => w.status === "approved")).toBe(true);
    expect(store.getSnapshot().tables.events).toEqual([]);
    // Rewriting mid-month keeps the weeks that already happened.
    draftPlan(store, { ...request, from: "2027-01-18" });
    expect(read().filter((w) => w.status === "approved")).toHaveLength(6);
  });
  it("an edited workout carries into a week still being planned", () => {
    const store = new Store(null);
    const workout = store.insert("workouts", { title: "Run", status: "approved" });
    const item = chooseItem(store, "2027-01-04", { kind: "workout", workout }, "2027-01-05", 600);
    updateWorkout(store, workout, { duration_min: 20 });
    expect(store.find("plan_items", item.id)!.duration_min).toBe(20);
  });
});

describe("workout feedback", () => {
  const store = new Store(null);
  const workout = store.insert("workouts", write().workouts[0]);
  it("offers shorter and easier versions without changing the original", () => {
    const short = adjust(workout, "short_on_time", [])!;
    expect(short.duration_min).toBe(20);
    expect(short.home_version.split("\n")).toHaveLength(2);
    expect(adjust(workout, "too_long", [])!.duration_min).toBe(35);
    expect(adjust(workout, "too_hard", [])!.notes).toMatch(/^Easier/);
    expect(adjust({ ...workout, duration_min: 20 }, "too_long", [])).toBeNull();
    expect(store.find("workouts", workout.id)).toEqual(workout);
  });
  it("swaps a disliked movement for one that asks for nothing new", () => {
    const [name] = movementsOf(workout);
    const swapped = adjust(workout, "dislike", [], name)!;
    expect(movementsOf({ ...workout, ...swapped })).not.toContain(name);
    expect(adjust({ ...workout, home_version: "1. Something else: 10", gym_version: "", crossfit_version: "" }, "dislike", [], "Something else")).toBeNull();
  });
});

describe("check-ins and progress", () => {
  it("answers directly, and only once there is something to answer", () => {
    expect(coachReply({ consistency: 4, energy: null, recovery: 3, pain: "" }, 1)).toBeNull();
    expect(coachReply({ consistency: 4, energy: 2, recovery: 2, pain: "" }, 4)).toMatch(/drop one hard session/);
    expect(["", "none", "No.", "n/a"].some(hasPain)).toBe(false);
    expect(hasPain("left knee, after runs")).toBe(true);
  });
  it("treats weeks with nothing logged as gaps, not zeros", () => {
    const store = new Store(null);
    saveBodyLog(store, "2027-01-05", { weight_lb: 150.4 });
    saveBodyLog(store, "2027-01-07", { weight_lb: 151 });
    saveDailyLog(store, "2027-01-05", { steps: 8000 });
    saveDailyLog(store, "2027-01-06", { water_oz: 60 });
    saveCheckIn(store, "2027-01-04", { energy: 4 });
    const t = store.getSnapshot().tables;
    const last = (m: Parameters<typeof weekly>[0]) => weekly(m, "2027-01-10", t).at(-1)!.value;
    expect([last("weight"), last("steps"), last("energy"), last("workouts")]).toEqual([150.7, 8000, 4, null]);
    expect(weekly("weight", "2027-01-10", t)[0].value).toBeNull();
  });
  it("finds period starts", () => {
    const store = new Store(null);
    for (const d of ["2027-01-03", "2027-01-04", "2027-01-06", "2027-01-31"]) saveBodyLog(store, d, { period: true });
    expect(periodStarts(store.getSnapshot().tables.body_logs)).toEqual(["2027-01-31", "2027-01-03"]);
  });
});

describe("suggestions", () => {
  const answers = { obstacle: "time" as const, minutes: 20, rhythm: "daily" as const };
  it("offers at most three, and never one that was turned down", () => {
    const ideas = stepsToward({ title: "Read" }, answers, NO_TWEAK, new Set());
    expect(ideas).toHaveLength(3);
    expect(stepsToward({ title: "Read" }, answers, NO_TWEAK, new Set([ideas[0].key])).map((i) => i.key)).not.toContain(ideas[0].key);
    expect(stepsToward({ title: "Read" }, answers, { ...NO_TWEAK, shorter: true }, new Set())[0].minutes).toBe(10);
  });
  it("starts from today's plan and respects the time there is", () => {
    const source = { blocks: [{ id: "1", title: "Run", duration_min: 45, category: "workout" }], goals: [{ title: "Read" }], milestones: [], resetDue: true };
    const ideas = nextSteps(source, { energy: "low", minutes: 10 }, NO_TWEAK, new Set());
    expect(ideas[0]).toMatchObject({ event_id: "1", minutes: 10 });
    expect(ideas.every((i) => i.minutes <= 10)).toBe(true);
  });
  it("finds free time without overlapping", () => {
    const busy = [{ start_min: 600, duration_min: 60 }, { start_min: 670, duration_min: 30 }];
    expect(freeStart(busy, 603, 1320, 20)).toBe(700);
    expect(freeStart(busy, 603, 1320, 10)).toBe(660);
    expect(freeStart(busy, 1310, 1320, 20)).toBeNull();
  });
});

it("reads rows saved before a field existed, without marking them changed", async () => {
  const remote = new FakeRemote();
  remote.files["workouts.json"] = [{ id: "w", title: "Old", duration_min: 30, deleted: false, version: 1, created_at: "2026-12-01" } as never];
  const store = new Store(null);
  store.connect(remote);
  await store.syncNow();
  expect(store.find("workouts", "w")).toMatchObject({ title: "Old", plan_id: null, notes: "" });
  expect(store.getSnapshot().unsent).toBe(0);
  store.update("workouts", "w", { plan_id: null });
  expect(remote.writes).toBe(0);
  void saveFeedback(store, { topic: "workout", reason: "too_hard", about: "Old", date: "2027-01-01" });
  expect(store.getSnapshot().unsent).toBe(1);
});
