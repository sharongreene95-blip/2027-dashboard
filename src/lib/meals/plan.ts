import type { Feedback, MealPlan, MealTag, PlannedMeal, Preferences } from "@/data/schema";
import { addDays } from "../dates";
import { takeTurn } from "../suggest";
import { type Food, STARTERS } from "./starters";

export type Matters = "easy" | "kids" | "cheap" | "protein" | "new";

export interface MealTweak {
  easier: boolean;
  aroundKids: boolean;
  cheaper: boolean;
  quick: boolean;
  round: number;
}
export const NO_MEAL_TWEAK: MealTweak = { easier: false, aroundKids: false, cheaper: false, quick: false, round: 0 };

export type MealPrefs = Pick<Preferences, "meal_people" | "meal_avoid" | "meal_leftovers" | "meal_prep">;

export interface MealRequest {
  week: string;
  dinners: number;
  busy: number;
  matters: Matters;
  tweak: MealTweak;
  prefs: MealPrefs;
  saved: Food[];
  pantry: string[];
  plans: MealPlan[];
  feedback: Feedback[];
  /** Ideas passed over on this screen. */
  skip: string[];
}

const BUSY_MINUTES = 20;
const singular = (word: string) => word.replace(/(oes|ies|s)$/, (end) => ({ oes: "o", ies: "y" })[end] ?? "");
const wordsOf = (text: string) => (text.toLowerCase().match(/[a-z]+/g) ?? []).map(singular);

/** "chicken" matches "chicken thighs", and "tomato" matches "diced tomatoes". */
export function sameFood(a: string, b: string): boolean {
  const [x, y] = [wordsOf(a), wordsOf(b)];
  if (!x.length || !y.length) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((word) => long.includes(word));
}

/** Everything that can be suggested: the person's own recipes first, then starters. */
export const allFoods = (saved: Food[]): Food[] => [
  ...saved,
  ...STARTERS.filter((s) => !saved.some((r) => r.title.toLowerCase() === s.title.toLowerCase())),
];

export const foodOf = (meal: Pick<PlannedMeal, "recipe_id">, saved: Food[]) =>
  meal.recipe_id ? [...saved, ...STARTERS].find((f) => f.id === meal.recipe_id) : undefined;

export interface MealIdea {
  food: Food;
  why: string;
  leftovers: boolean;
}

/** Picks dinners by simple points. Quick ones are kept back for the busy nights. */
export function suggestDinners(request: MealRequest): MealIdea[] {
  const { week, dinners, matters, tweak, prefs, saved, pantry, plans, feedback, skip } = request;
  const disliked = new Set(
    feedback.filter((f) => f.topic === "meal" && f.reason === "dislike").map((f) => f.about.toLowerCase()),
  );
  const recent = plans
    .filter((p) => p.week_start < week && p.week_start >= addDays(week, -14))
    .flatMap((p) => p.meals.map((m) => m.title.toLowerCase()));
  const wants = new Set<MealTag>([
    ...(matters === "kids" || tweak.aroundKids ? (["kids"] as const) : []),
    ...(matters === "cheap" || tweak.cheaper ? (["cheap"] as const) : []),
    ...(matters === "protein" ? (["protein"] as const) : []),
    ...(prefs.meal_prep ? (["prep"] as const) : []),
  ]);
  const limit = tweak.quick ? BUSY_MINUTES : tweak.easier || matters === "easy" ? 30 : Infinity;

  const ranked = allFoods(saved)
    .filter(
      (f) =>
        f.kind === "dinner" &&
        f.minutes <= limit &&
        !disliked.has(f.title.toLowerCase()) &&
        !skip.includes(f.id) &&
        !prefs.meal_avoid.some((a) => sameFood(a, f.title) || linesOf(f.ingredients).some((l) => sameFood(a, l.name))),
    )
    .map((food, order) => {
      const have = pantry.filter((p) => linesOf(food.ingredients).some((l) => sameFood(p, l.name)));
      const used = recent.includes(food.title.toLowerCase());
      const matched = [...wants].filter((t) => food.tags.includes(t)).length;
      const own = saved.includes(food) ? (matters === "new" ? -3 : 2) : 0;
      return {
        food,
        have,
        points: matched * 3 + have.length * 2 + own - (used ? (matters === "new" ? 20 : 6) : 0) - order / 100,
      };
    })
    .sort((a, b) => b.points - a.points);

  const cook = prefs.meal_leftovers ? Math.ceil(dinners / 2) : dinners;
  const quickOnes = ranked.filter((r) => r.food.minutes <= BUSY_MINUTES);
  // Leftover nights are the easiest nights there are, so they cover busy ones first.
  const quickNeeded = Math.min(Math.max(0, request.busy - (dinners - cook)), cook, quickOnes.length);
  const quick = takeTurn(quickOnes, tweak.round, quickNeeded);
  const rest = takeTurn(ranked.filter((r) => !quick.includes(r)), tweak.round, cook - quick.length);

  const ideas = [...quick, ...rest].map(({ food, have }): MealIdea => ({
    food,
    leftovers: false,
    why: have.length ? `Uses your ${have.slice(0, 2).join(" and ")}` : quick.some((q) => q.food === food) ? "For a busy night" : "",
  }));
  const doubled = [...ideas].sort((a, b) => Number(b.food.tags.includes("prep")) - Number(a.food.tags.includes("prep")));
  return [
    ...ideas,
    ...doubled.slice(0, Math.max(0, dinners - ideas.length)).filter(() => prefs.meal_leftovers).map((i) => ({ ...i, leftovers: true, why: "Leftovers. Cook double the first time" })),
  ];
}

// Groceries

export interface Line {
  amount: string;
  name: string;
}

const UNITS =
  "lbs?|oz|g|kg|cups?|tbsp|tsp|cans?|bags?|bunch(?:es)?|jars?|packs?|packets?|cloves?|heads?|loaf|loaves|bottles?|tubs?|cartons?|dozen";
const AMOUNT = new RegExp(`^([\\d./¼½¾–-]+(?:\\s+(?:${UNITS})\\b)?)\\s+(.+)$`, "i");

export const linesOf = (ingredients: string): Line[] =>
  ingredients
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const match = AMOUNT.exec(line);
      return match ? { amount: match[1], name: match[2] } : { amount: "", name: line };
    });

const split = (amount: string) => {
  const match = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(amount);
  return match && !/^[./¼½¾–-]/.test(match[2]) ? { count: Number(match[1]), unit: singular(match[2].toLowerCase()), shown: match[2] } : null;
};
const ALWAYS_SAME = /^(lb|oz|g|kg|tbsp|tsp|dozen)?$/;
function written(count: number, unit: string): string {
  const one = singular(unit.toLowerCase()).replace(/^bunche$/, "bunch").replace(/^loave$/, "loaf");
  const many = ALWAYS_SAME.test(one) ? one : one === "bunch" ? "bunches" : one === "loaf" ? "loaves" : `${one}s`;
  return `${Math.round(count * 100) / 100} ${count > 1 ? many : one}`.trim();
}

/** Rounds up to the next half, since nobody buys 1.13 lb. */
function scale(amount: string, by: number): string {
  const part = split(amount);
  return part && by !== 1 ? written(Math.ceil(part.count * by * 2) / 2, part.shown) : amount;
}

function add(a: string, b: string): string {
  const [x, y] = [split(a), split(b)];
  if (x && y && x.unit === y.unit) return written(x.count + y.count, y.count > x.count ? y.shown : x.shown);
  return [a, b].filter(Boolean).join(" + ");
}

/** What a week's meals need, less what is in the house or already on the list. */
export function groceriesFor(
  meals: PlannedMeal[],
  saved: Food[],
  people: number,
  pantry: string[],
  listed: string[],
): { buy: Line[]; have: Line[]; unknown: string[] } {
  const total = new Map<string, Line>();
  const unknown: string[] = [];
  for (const meal of meals) {
    if (meal.leftovers) continue;
    const food = foodOf(meal, saved);
    if (!food?.ingredients.trim()) {
      unknown.push(meal.title);
      continue;
    }
    const nights = 1 + meals.filter((m) => m.leftovers && m.recipe_id === meal.recipe_id).length;
    for (const { amount, name } of linesOf(food.ingredients)) {
      const key = wordsOf(name).join(" ") || name;
      const more = scale(amount, (people * nights) / Math.max(1, food.servings));
      const before = total.get(key);
      total.set(key, { name: before?.name ?? name, amount: before ? add(before.amount, more) : more });
    }
  }
  const all = [...total.values()].filter((l) => !listed.some((n) => wordsOf(n).join() === wordsOf(l.name).join()));
  const inHouse = (l: Line) => pantry.some((p) => sameFood(p, l.name));
  return { buy: all.filter((l) => !inHouse(l)), have: all.filter(inHouse), unknown };
}

const AISLES: [string, RegExp][] = [
  ["Frozen", /frozen/],
  ["Canned, dry and sauces", /can of|canned|diced tomato|sauce|salsa|paste|broth|(?<!green )bean|lentil|chickpea|coconut milk|\brice|pasta|spaghetti|ziti|couscous|crumb|seasoning|oil|soy|pickle|flour|sugar|cereal|oat|spice/],
  ["Meat and fish", /chicken|turkey|beef|pork|salmon|shrimp|fish|sausage|bacon|ham|tuna|steak/],
  ["Dairy and eggs", /\beggs?\b|milk|cheese|mozzarella|ricotta|feta|yogurt|butter|cream|tzatziki/],
  ["Bread", /bread|bun|tortilla|naan|bagel|roll|loaf/],
  ["Produce", /potato|broccoli|lettuce|pepper|onion|carrot|tomato|cucumber|lemon|lime|garlic|spinach|green|zucchini|banana|apple|berr|fruit|salad|slaw|herb|avocado|hummus|vegetable/],
];
export const AISLE_ORDER = ["Produce", "Meat and fish", "Dairy and eggs", "Bread", "Canned, dry and sauces", "Frozen", "Other"];

export const aisleOf = (name: string) =>
  AISLES.find(([, words]) => words.test(name.toLowerCase()))?.[0] ?? "Other";
