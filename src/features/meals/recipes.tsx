"use client";

import { AddLine, Choice, ChoiceMany, ConfirmButton, Disclosure, NumberField, TextField } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { MealTag, Recipe } from "@/data/schema";
import { STARTERS } from "@/lib/meals/starters";
import { FoodDetails } from "./food-details";
import { KINDS } from "./week-meals";

const TAGS: { value: MealTag; label: string }[] = [
  { value: "kids", label: "Kids eat it" },
  { value: "cheap", label: "Cheap" },
  { value: "protein", label: "Protein" },
  { value: "meatless", label: "Meatless" },
  { value: "prep", label: "Make ahead" },
];

export function Recipes() {
  const { store, data } = useDashboard();
  const recipes = [...data.recipes].sort((a, b) => a.title.localeCompare(b.title));
  const starters = STARTERS.filter((s) => !recipes.some((r) => r.title.toLowerCase() === s.title.toLowerCase()));
  return (
    <>
      {!recipes.length && <p className="muted">No saved recipes yet. Your own come first in suggestions.</p>}
      {recipes.map((r) => (
        <Disclosure key={r.id} title={r.title} summary={`${KINDS.find((k) => k.value === r.kind)!.label} · ${r.minutes} min`}>
          <RecipeForm recipe={r} />
        </Disclosure>
      ))}
      <AddLine label="Add a recipe" onAdd={(title) => store.insert("recipes", { title })} />
      <Disclosure title="Starter ideas" summary={`${starters.length} simple dinners that come with the app`}>
        {starters.map((s) => (
          <Disclosure key={s.id} title={s.title} summary={`${s.minutes} min`}>
            <FoodDetails food={s} />
            <button
              onClick={() => {
                const { title, kind, servings, minutes, ingredients, steps, tags } = s;
                store.insert("recipes", { title, kind, servings, minutes, ingredients, steps, tags });
              }}
            >
              Save to our recipes
            </button>
          </Disclosure>
        ))}
      </Disclosure>
    </>
  );
}

function RecipeForm({ recipe }: { recipe: Recipe }) {
  const { store, prefs } = useDashboard();
  const save = (patch: Partial<Recipe>) => store.update("recipes", recipe.id, patch);
  return (
    <>
      <TextField label="Name" required value={recipe.title} onSave={(title) => save({ title: title.trim() })} />
      <Choice label="Kind" options={KINDS} value={recipe.kind} onChange={(kind) => save({ kind })} />
      <div className="row">
        <NumberField label="Serves" min={1} max={50} value={recipe.servings} onSave={(servings) => save({ servings })} />
        <NumberField label="Minutes" min={1} max={1440} value={recipe.minutes} onSave={(minutes) => save({ minutes })} />
      </div>
      <TextField label="Ingredients, one per line" placeholder={"2 cups rice\n1 lb chicken"} multiline value={recipe.ingredients} onSave={(ingredients) => save({ ingredients })} />
      <TextField label="Steps" multiline value={recipe.steps} onSave={(steps) => save({ steps })} />
      <ChoiceMany label="Good for" options={TAGS} value={recipe.tags} onChange={(tags) => save({ tags })} />
      {prefs.meal_macros && (
        <div className="row">
          <NumberField label="Protein, g" max={500} value={recipe.protein_g} onSave={(protein_g) => save({ protein_g })} />
          <NumberField label="Carbs, g" max={500} value={recipe.carbs_g} onSave={(carbs_g) => save({ carbs_g })} />
          <NumberField label="Fat, g" max={500} value={recipe.fat_g} onSave={(fat_g) => save({ fat_g })} />
        </div>
      )}
      <ConfirmButton question="Remove this recipe?" confirm="Remove" onConfirm={() => store.remove("recipes", recipe.id)}>
        Remove recipe
      </ConfirmButton>
    </>
  );
}
