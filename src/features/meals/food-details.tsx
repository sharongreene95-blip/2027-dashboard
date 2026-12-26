import type { Food } from "@/lib/meals/starters";
import { useDashboard } from "@/data/provider";

/** A recipe, for reading. */
export function FoodDetails({ food }: { food: Food }) {
  const { prefs } = useDashboard();
  const macros = ([["protein", food.protein_g], ["carbs", food.carbs_g], ["fat", food.fat_g]] as const).filter(([, g]) => g);
  return (
    <>
      <p className="muted small">
        {food.minutes} min · serves {food.servings}
        {prefs.meal_macros && macros.length > 0 && ` · each serving: ${macros.map(([name, g]) => `${g} g ${name}`).join(", ")}`}
      </p>
      {food.ingredients && <p className="lines">{food.ingredients}</p>}
      {food.steps && <p className="lines">{food.steps}</p>}
    </>
  );
}
