import { describe, expect, it } from "vitest";
import type { Feedback, PlannedMeal } from "@/data/schema";
import { AISLE_ORDER, aisleOf, groceriesFor, linesOf, type MealRequest, NO_MEAL_TWEAK, sameFood, suggestDinners } from "@/lib/meals/plan";
import { type Food, STARTERS } from "@/lib/meals/starters";

const request: MealRequest = {
  week: "2027-01-04", dinners: 4, busy: 0, matters: "kids", tweak: NO_MEAL_TWEAK,
  prefs: { meal_people: 4, meal_avoid: [], meal_leftovers: false, meal_prep: false },
  saved: [], pantry: [], plans: [], feedback: [], skip: [],
};
const titles = (more: Partial<MealRequest> = {}) => suggestDinners({ ...request, ...more }).map((i) => i.food.title);
const meal = (title: string, leftovers = false): PlannedMeal => ({
  id: title + leftovers, title, kind: "dinner", leftovers, date: null, recipe_id: STARTERS.find((s) => s.title === title)?.id ?? null,
});

describe("meal ideas", () => {
  it("offers the number asked for, with quick ones for busy nights", () => {
    expect(new Set(titles()).size).toBe(4);
    const busy = suggestDinners({ ...request, busy: 3 });
    expect(busy.filter((i) => i.food.minutes <= 20).length).toBeGreaterThanOrEqual(3);
    expect(suggestDinners({ ...request, tweak: { ...NO_MEAL_TWEAK, quick: true } }).every((i) => i.food.minutes <= 20)).toBe(true);
  });
  it("respects dislikes and foods to avoid, and changes with 'Try again'", () => {
    const [first] = titles();
    const no: Feedback = { id: "f", deleted: false, version: 0, created_at: "", topic: "meal", reason: "dislike", about: first, date: "2027-01-01" };
    expect(titles({ feedback: [no] })).not.toContain(first);
    const noBeans = suggestDinners({ ...request, dinners: 7, prefs: { ...request.prefs, meal_avoid: ["beans", "shrimp"] } });
    expect(noBeans.some((i) => /bean|shrimp/i.test(i.food.ingredients))).toBe(false);
    expect(titles({ tweak: { ...NO_MEAL_TWEAK, round: 1 } })).not.toEqual(titles());
  });
  it("uses food already in the house, and doesn't repeat last week", () => {
    expect(titles({ pantry: ["salmon", "lemon", "green beans", "rice"] })[0]).toBe("Salmon, rice and green beans");
    const last = titles();
    const plans = [{ id: "p", deleted: false, version: 0, created_at: "", week_start: "2026-12-28", meals: last.map((t) => meal(t)) }];
    expect(titles({ plans }).some((t) => last.includes(t))).toBe(false);
  });
  it("cooks double when leftovers are wanted", () => {
    const ideas = suggestDinners({ ...request, dinners: 5, prefs: { ...request.prefs, meal_leftovers: true } });
    expect(ideas).toHaveLength(5);
    expect(ideas.filter((i) => i.leftovers)).toHaveLength(2);
  });
});

describe("groceries", () => {
  it("reads ingredient lines", () => {
    expect(linesOf("- 1.5 lb ground turkey\n2 cans black beans\nsalt\n8 eggs")).toEqual([
      { amount: "1.5 lb", name: "ground turkey" }, { amount: "2 cans", name: "black beans" },
      { amount: "", name: "salt" }, { amount: "8", name: "eggs" },
    ]);
    expect(sameFood("Tomatoes", "diced tomato")).toBe(true);
    expect(sameFood("rice", "licorice")).toBe(false);
  });
  it("adds up amounts, scales for people and leftovers, and skips what's in the house", () => {
    const meals = [meal("Bean and cheese quesadillas"), meal("Ground turkey tacos"), meal("Ground turkey tacos", true), meal("Grandma’s soup")];
    const { buy, have, unknown } = groceriesFor(meals, [], 2, ["salsa"], ["Lettuce"]);
    const amount = (name: string) => buy.find((l) => l.name === name)?.amount;
    expect(amount("ground turkey")).toBe("1.5 lb");
    expect(amount("tortillas")).toBe("16");
    expect(have.map((l) => l.name)).toEqual(["salsa"]);
    expect(buy.some((l) => l.name === "lettuce")).toBe(false);
    expect(unknown).toEqual(["Grandma’s soup"]);
  });
  it("writes amounts the way people do", () => {
    const amounts = (people: number) => Object.fromEntries(groceriesFor([meal("Egg fried rice"), meal("Bean and cheese quesadillas")], [], people, [], []).buy.map((l) => [l.name, l.amount]));
    expect(amounts(8)).toMatchObject({ "green onions": "2 bunches", salsa: "2 jars", "soy sauce": "6 tbsp", eggs: "16" });
    expect(amounts(2)).toMatchObject({ "black beans": "1 can" });
  });
  it("scales a saved recipe", () => {
    const soup: Food = { ...STARTERS[0], id: "mine", title: "Soup", servings: 6, ingredients: "3 cups broth\n½ onion" };
    expect(groceriesFor([{ ...meal("Soup"), recipe_id: "mine" }], [soup], 4, [], []).buy).toEqual([
      { amount: "2 cups", name: "broth" }, { amount: "½", name: "onion" },
    ]);
  });
  it("knows an aisle for every starter ingredient", () => {
    const missing = STARTERS.flatMap((s) => linesOf(s.ingredients)).map((l) => l.name).filter((n) => aisleOf(n) === "Other");
    expect(missing).toEqual([]);
    expect(AISLE_ORDER).toContain(aisleOf("bell peppers"));
    expect(aisleOf("green beans")).toBe("Produce");
  });
});
