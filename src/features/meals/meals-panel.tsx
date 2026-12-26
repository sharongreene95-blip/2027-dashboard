"use client";

import { useState } from "react";
import { Choice } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import { addDays, resetWeek, weekLabel, weekStart } from "@/lib/dates";
import { FoodPreferences } from "./food-preferences";
import { Groceries } from "./groceries";
import { Recipes } from "./recipes";
import { WeekMeals } from "./week-meals";

const VIEWS = [
  { value: "week", label: "Meals" },
  { value: "groceries", label: "Groceries" },
  { value: "recipes", label: "Recipes" },
  { value: "food", label: "Setup" },
] as const;

/** Meals live here only. They never appear on the planner as events. */
export function MealsPanel() {
  const { today } = useDashboard();
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("week");
  const thisWeek = weekStart(today);
  const [week, setWeek] = useState(() => resetWeek(today));
  return (
    <div className="stack">
      <Choice label="View" hideLabel options={[...VIEWS]} value={view} onChange={setView} />
      {(view === "week" || view === "groceries") && (
        <Choice
          label="Week"
          hideLabel
          options={[thisWeek, addDays(thisWeek, 7)].map((w) => ({
            value: w,
            label: `${w === thisWeek ? "This week" : "Next week"}, ${weekLabel(w)}`,
          }))}
          value={week}
          onChange={setWeek}
        />
      )}
      {view === "week" && <WeekMeals key={week} week={week} />}
      {view === "groceries" && <Groceries key={week} week={week} />}
      {view === "recipes" && <Recipes />}
      {view === "food" && <FoodPreferences />}
    </div>
  );
}
