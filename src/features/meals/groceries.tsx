"use client";

import { useState } from "react";
import { AddLine, Check, ConfirmButton, Disclosure, plural, TextField } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { GroceryItem } from "@/data/schema";
import { AISLE_ORDER, aisleOf, groceriesFor, type Line, linesOf } from "@/lib/meals/plan";

export function Groceries({ week }: { week: string }) {
  const { store, data } = useDashboard();
  const [suggesting, setSuggesting] = useState(false);
  const items = [...data.grocery_items].sort((a, b) => a.name.localeCompare(b.name));
  const left = items.filter((i) => !i.checked);
  const got = items.filter((i) => i.checked);
  const meals = data.meal_plans.find((p) => p.week_start === week)?.meals ?? [];
  const add = (lines: Line[]) => lines.forEach(({ name, amount }) => store.insert("grocery_items", { name, amount }));
  return (
    <>
      {suggesting ? (
        <Suggested week={week} onAdd={(lines) => { add(lines); setSuggesting(false); }} onClose={() => setSuggesting(false)} />
      ) : (
        <button disabled={!meals.length} onClick={() => setSuggesting(true)}>
          Suggest grocery list
        </button>
      )}
      {!meals.length && <p className="muted small">Plan a meal for this week to get a suggested list, or add things yourself.</p>}
      {!items.length && <p className="muted">The list is empty.</p>}
      {AISLE_ORDER.map((aisle) => {
        const here = left.filter((i) => aisleOf(i.name) === aisle);
        return (
          here.length > 0 && (
            <div key={aisle}>
              <h4>{aisle}</h4>
              {here.map((i) => (
                <Item key={i.id} item={i} />
              ))}
            </div>
          )
        );
      })}
      <AddLine label="Add an item" onAdd={(text) => add(linesOf(text))} />
      {got.length > 0 && (
        <>
          <Disclosure title="In the cart" summary={plural(got.length, "item")}>
            {got.map((i) => (
              <Item key={i.id} item={i} />
            ))}
          </Disclosure>
          <div className="row">
            <button
              onClick={() => {
                const known = new Set(data.pantry_items.map((p) => p.name.toLowerCase()));
                for (const i of got) {
                  if (!known.has(i.name.toLowerCase())) store.insert("pantry_items", { name: i.name });
                  store.remove("grocery_items", i.id);
                }
              }}
            >
              Bought: move to food at home
            </button>
            <ConfirmButton
              question={`Remove ${plural(got.length, "checked item")} from the list?`}
              confirm="Remove"
              onConfirm={() => got.forEach((i) => store.remove("grocery_items", i.id))}
            >
              Just clear them
            </ConfirmButton>
          </div>
        </>
      )}
    </>
  );
}

function Item({ item }: { item: GroceryItem }) {
  const { store } = useDashboard();
  const [editing, setEditing] = useState(false);
  const save = (patch: Partial<GroceryItem>) => store.update("grocery_items", item.id, patch);
  if (editing) {
    return (
      <div className="stack tight">
        <div className="row">
          <TextField label="Item" required value={item.name} onSave={(name) => save({ name: name.trim() })} />
          <TextField label="Amount" value={item.amount} onSave={(amount) => save({ amount })} />
        </div>
        <div className="row">
          <button onClick={() => setEditing(false)}>Done</button>
          <button className="quiet" onClick={() => store.remove("grocery_items", item.id)}>
            Remove
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="line">
      <Check
        checked={item.checked}
        onChange={(checked) => save({ checked })}
        label={
          <>
            {item.name} {item.amount && <span className="muted">{item.amount}</span>}
          </>
        }
      />
      <button className="quiet small" aria-label={`Edit ${item.name}`} onClick={() => setEditing(true)}>
        Edit
      </button>
    </div>
  );
}

/** A draft list. Only what stays checked is added. */
function Suggested({ week, onAdd, onClose }: { week: string; onAdd: (lines: Line[]) => void; onClose: () => void }) {
  const { data, prefs } = useDashboard();
  const meals = data.meal_plans.find((p) => p.week_start === week)?.meals ?? [];
  const { buy, have, unknown } = groceriesFor(
    meals,
    data.recipes,
    prefs.meal_people,
    data.pantry_items.map((p) => p.name),
    data.grocery_items.filter((i) => !i.checked).map((i) => i.name),
  );
  const [changed, setChanged] = useState<string[]>([]);
  const toggle = (name: string) =>
    setChanged(changed.includes(name) ? changed.filter((n) => n !== name) : [...changed, name]);
  const chosen = [...buy.filter((l) => !changed.includes(l.name)), ...have.filter((l) => changed.includes(l.name))];
  const row = (line: Line, on: boolean) => (
    <Check
      key={line.name}
      checked={on !== changed.includes(line.name)}
      onChange={() => toggle(line.name)}
      label={
        <>
          {line.name} {line.amount && <span className="muted">{line.amount}</span>}
        </>
      }
    />
  );
  return (
    <section className="suggest stack" aria-label="Suggested grocery list">
      <p className="muted small">A draft for {plural(prefs.meal_people, "person", "people")}. Uncheck what you don’t need.</p>
      {buy.length ? <div>{buy.map((l) => row(l, true))}</div> : <p>Nothing new to buy for these meals.</p>}
      {have.length > 0 && (
        <div>
          <h4>You may already have</h4>
          {have.map((l) => row(l, false))}
        </div>
      )}
      {unknown.length > 0 && <p className="muted small">No ingredients saved for {unknown.join(", ")}. Add those yourself.</p>}
      <div className="row">
        <button className="primary" disabled={!chosen.length} onClick={() => onAdd(chosen)}>
          Add {plural(chosen.length, "item")}
        </button>
        <button className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}
