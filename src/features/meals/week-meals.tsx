"use client";

import { useState } from "react";
import { AddLine, Choice, Disclosure } from "@/components/ui";
import { saveFeedback, saveMeals } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { MealKind, PlannedMeal } from "@/data/schema";
import { shortWeekday, weekDays } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { foodOf, type Matters, type MealIdea, type MealTweak, NO_MEAL_TWEAK, suggestDinners } from "@/lib/meals/plan";
import { type Question, SuggestFlow } from "../suggest/suggest-flow";
import { FoodDetails } from "./food-details";

export const KINDS: { value: MealKind; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

type Answers = { dinners: number; busy: number; matters: Matters };
const QUESTIONS: Question<Answers>[] = [
  { key: "dinners", label: "How many dinners do you need?", options: [2, 3, 4, 5, 6, 7].map((value) => ({ value, label: String(value) })) },
  {
    key: "busy",
    label: "How many of those nights are busy?",
    options: [0, 1, 2, 3, 4].map((value) => ({ value, label: value ? (value === 4 ? "4+" : String(value)) : "None" })),
  },
  {
    key: "matters",
    label: "What matters most?",
    options: [
      { value: "easy", label: "Easy" },
      { value: "kids", label: "Kids will eat it" },
      { value: "cheap", label: "Cheap" },
      { value: "protein", label: "Protein" },
      { value: "new", label: "Something new" },
    ],
  },
];

export function WeekMeals({ week }: { week: string }) {
  const { store, data } = useDashboard();
  const meals = data.meal_plans.find((p) => p.week_start === week)?.meals ?? [];
  const save = (next: PlannedMeal[]) => saveMeals(store, week, next);
  const [kind, setKind] = useState<MealKind>("dinner");
  return (
    <>
      {!meals.length && <p className="muted">No meals planned. That’s fine, too.</p>}
      {meals.length > 0 && (
        <div>
          {meals.map((meal) => (
            <PlannedMealRow
              key={meal.id}
              meal={meal}
              week={week}
              onChange={(patch) => save(meals.map((m) => (m.id === meal.id ? { ...m, ...patch } : m)))}
              onRemove={() => save(meals.filter((m) => m.id !== meal.id))}
            />
          ))}
        </div>
      )}
      <SuggestFlow<Answers, MealTweak>
        button="Suggest meals"
        questions={QUESTIONS}
        start={NO_MEAL_TWEAK}
        says={["again", "easier", "quick", "aroundKids", "cheaper"]}
      >
        {(answers, tweak, close) => (
          <MealIdeas
            week={week}
            answers={answers}
            tweak={tweak}
            onApprove={(ideas) => {
              save([
                ...meals,
                ...ideas.map(({ food, leftovers }) => ({
                  id: newId(),
                  title: food.title,
                  kind: "dinner" as const,
                  recipe_id: food.id,
                  leftovers,
                  date: null,
                })),
              ]);
              close();
            }}
          />
        )}
      </SuggestFlow>
      <Disclosure title="Add a meal yourself">
        <Choice label="Kind" hideLabel options={KINDS} value={kind} onChange={setKind} />
        <AddLine
          label="What is it?"
          onAdd={(title) => {
            const known = data.recipes.find((r) => r.title.toLowerCase() === title.toLowerCase());
            save([...meals, { id: newId(), title, kind, recipe_id: known?.id ?? null, leftovers: false, date: null }]);
          }}
        />
      </Disclosure>
    </>
  );
}

function MealIdeas({
  week,
  answers,
  tweak,
  onApprove,
}: {
  week: string;
  answers: Answers;
  tweak: MealTweak;
  onApprove: (ideas: MealIdea[]) => void;
}) {
  const { store, data, prefs, today } = useDashboard();
  const [skip, setSkip] = useState<string[]>([]);
  const ideas = suggestDinners({
    ...answers,
    week,
    tweak,
    prefs,
    skip,
    saved: data.recipes,
    pantry: data.pantry_items.map((p) => p.name),
    plans: data.meal_plans,
    feedback: data.feedback,
  });
  if (!ideas.length) return <p>Nothing fits all of that. Change an answer, or loosen a food to avoid under “Setup”.</p>;
  return (
    <>
      <p className="muted small">A draft. Nothing is planned until you approve it.</p>
      <div>
        {ideas.map(({ food, why, leftovers }) => (
          <div className="idea" key={food.id + leftovers}>
            <details>
              <summary>
                {food.title}
                <small>{[why, !leftovers && `${food.minutes} min`].filter(Boolean).join(" · ")}</small>
              </summary>
              <div className="stack tight">
                <FoodDetails food={food} />
              </div>
            </details>
            {!leftovers && (
              <div className="row">
                <button type="button" className="quiet small" aria-label={`Swap ${food.title}`} onClick={() => setSkip([...skip, food.id])}>
                  Swap
                </button>
                <button
                  type="button"
                  className="quiet small"
                  aria-label={`I don’t like this: ${food.title}`}
                  onClick={() => saveFeedback(store, { topic: "meal", reason: "dislike", about: food.title, date: today })}
                >
                  I don’t like this
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {ideas.length < answers.dinners && <p className="muted small">That’s everything that fits.</p>}
      <button type="button" className="primary" onClick={() => onApprove(ideas)}>
        Approve these meals
      </button>
    </>
  );
}

function PlannedMealRow({
  meal,
  week,
  onChange,
  onRemove,
}: {
  meal: PlannedMeal;
  week: string;
  onChange: (patch: Partial<PlannedMeal>) => void;
  onRemove: () => void;
}) {
  const { store, data, today } = useDashboard();
  const food = foodOf(meal, data.recipes);
  const starter = food?.id.startsWith("starter:");
  const kind = KINDS.find((k) => k.value === meal.kind)!.label;
  return (
    <Disclosure
      title={meal.title}
      summary={[kind, meal.leftovers && "leftovers", meal.date ? shortWeekday(meal.date) : "any day"].filter(Boolean).join(" · ")}
    >
      <Choice
        label="Day, if it helps"
        options={[{ value: "", label: "Any day" }, ...weekDays(week).map((d) => ({ value: d, label: shortWeekday(d) }))]}
        value={meal.date ?? ""}
        onChange={(date) => onChange({ date: date || null })}
      />
      {food && <FoodDetails food={food} />}
      <div className="row">
        {food && starter && (
          <button
            onClick={() => {
              const { title, kind: k, servings, minutes, ingredients, steps, tags } = food;
              const saved = store.insert("recipes", { title, kind: k, servings, minutes, ingredients, steps, tags });
              onChange({ recipe_id: saved.id });
            }}
          >
            Save to our recipes
          </button>
        )}
        <button className="quiet" onClick={onRemove}>
          Remove
        </button>
        <button
          className="quiet"
          onClick={() => {
            saveFeedback(store, { topic: "meal", reason: "dislike", about: meal.title, date: today });
            onRemove();
          }}
        >
          Not again
        </button>
      </div>
    </Disclosure>
  );
}
