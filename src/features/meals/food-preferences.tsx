"use client";

import { AddLine, Check, Disclosure, NumberField, plural } from "@/components/ui";
import { savePreferences } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { Patch } from "@/data/schema";

/** What meal suggestions take into account. */
export function FoodPreferences() {
  const { store, data, prefs } = useDashboard();
  const save = (patch: Patch<"preferences">) => savePreferences(store, patch);
  const pantry = [...data.pantry_items].sort((a, b) => a.name.localeCompare(b.name));
  const disliked = data.feedback.filter((f) => f.topic === "meal");
  return (
    <>
      <NumberField label="People eating" min={1} max={20} value={prefs.meal_people} onSave={(meal_people) => save({ meal_people })} />
      <div>
        <Check label="Cook double, so leftovers cover a second night" checked={prefs.meal_leftovers} onChange={(meal_leftovers) => save({ meal_leftovers })} />
        <Check label="Prefer food I can make ahead" checked={prefs.meal_prep} onChange={(meal_prep) => save({ meal_prep })} />
        <Check
          label={
            <>
              Show protein, carbs and fat on recipes
              <small>You enter them. The app never makes up numbers.</small>
            </>
          }
          checked={prefs.meal_macros}
          onChange={(meal_macros) => save({ meal_macros })}
        />
      </div>
      <Disclosure title="Food at home" summary={pantry.length ? plural(pantry.length, "item") : "Suggestions use this up first"}>
        {pantry.map((p) => (
          <Removable key={p.id} name={p.name} onRemove={() => store.remove("pantry_items", p.id)} />
        ))}
        <AddLine label="Add something you have" onAdd={(name) => store.insert("pantry_items", { name })} />
      </Disclosure>
      <Disclosure title="Foods to avoid" summary={prefs.meal_avoid.join(", ") || "None"}>
        {prefs.meal_avoid.map((name) => (
          <Removable key={name} name={name} onRemove={() => save({ meal_avoid: prefs.meal_avoid.filter((a) => a !== name) })} />
        ))}
        <AddLine
          label="Add a food"
          onAdd={(name) => !prefs.meal_avoid.includes(name) && save({ meal_avoid: [...prefs.meal_avoid, name] })}
        />
        <p className="muted small">This checks names only. For an allergy, always read the ingredients and labels yourself.</p>
      </Disclosure>
      {disliked.length > 0 && (
        <Disclosure title="Meals you don’t want again" summary={plural(disliked.length, "meal")}>
          {disliked.map((f) => (
            <Removable key={f.id} name={f.about} onRemove={() => store.remove("feedback", f.id)} />
          ))}
        </Disclosure>
      )}
    </>
  );
}

function Removable({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <div className="line">
      <p>{name}</p>
      <button className="quiet small" aria-label={`Remove ${name}`} onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}
