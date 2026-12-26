"use client";

import { Check, Choice, ChoiceMany, Disclosure, NumberField, plural, TextField } from "@/components/ui";
import { useDashboard } from "@/data/provider";
import type { CoachSetup, HomeGear, Level, Limit, NutritionFocus, Place } from "@/data/schema";
import { NUTRITION } from "@/lib/coach/plan";

const PLACES: { value: Place; label: string }[] = [
  { value: "home", label: "Home" },
  { value: "gym", label: "Planet Fitness" },
  { value: "crossfit", label: "CrossFit gym" },
];
const GEAR: { value: HomeGear; label: string }[] = [
  { value: "dumbbells", label: "Dumbbells" },
  { value: "bands", label: "Bands" },
  { value: "walking_pad", label: "Walking pad" },
];
const LEVELS: { value: Level; label: string }[] = [
  { value: "new", label: "New to this" },
  { value: "some", label: "Some experience" },
  { value: "experienced", label: "Experienced" },
];
const LIMITS: { value: Limit; label: string }[] = [
  { value: "knees", label: "Knees" },
  { value: "back", label: "Lower back" },
  { value: "shoulders", label: "Shoulders" },
  { value: "wrists", label: "Wrists" },
  { value: "clinician", label: "Waiting for a doctor’s OK" },
];
const FOODS = (Object.keys(NUTRITION) as NutritionFocus[]).map((value) => ({ value, label: NUTRITION[value].label }));
const MOST_DAYS = 6;

export const defaultSetup = (weekly: string[]): CoachSetup => ({
  places: ["home", "gym", "crossfit"],
  gear: [],
  days: Math.min(MOST_DAYS, Math.max(3, weekly.length + 2)),
  minutes: 45,
  level: "some",
  limits: [],
  limit_note: "",
  nutrition: "none",
  keep: weekly,
});

const list = <T extends string>(options: { value: T; label: string }[], chosen: T[], none: string) =>
  options.filter((o) => chosen.includes(o.value)).map((o) => o.label).join(", ") || none;

/** Equipment, days, time, level, limitations and food focus, each on one line until opened. */
export function SetupForm({
  setup,
  onChange,
  open,
}: {
  setup: CoachSetup;
  onChange: (setup: CoachSetup) => void;
  open: boolean;
}) {
  const { data } = useDashboard();
  const set = (patch: Partial<CoachSetup>) => onChange({ ...setup, ...patch });
  const weekly = data.workouts.filter((w) => !w.week_start);
  const added = Math.max(0, setup.days - setup.keep.length);
  return (
    <div className="stack">
      <Disclosure title="Equipment" startOpen={open} summary={`${list(PLACES, setup.places, "Choose a place")} · at home: ${list(GEAR, setup.gear, "bodyweight").toLowerCase()}`}>
        <ChoiceMany label="Where you can train" options={PLACES} value={setup.places} onChange={(places) => set({ places })} />
        <ChoiceMany label="What you have at home" options={GEAR} value={setup.gear} onChange={(gear) => set({ gear })} />
      </Disclosure>
      <Disclosure title="Workout days" startOpen={open} summary={`${plural(setup.days, "day")} a week, ${added ? `${added} from the coach` : "all yours already"}`}>
        {weekly.length > 0 && (
          <fieldset>
            <legend>Already in your week. The plan works around these.</legend>
            {weekly.map((w) => (
              <Check
                key={w.id}
                label={w.title}
                checked={setup.keep.includes(w.id)}
                onChange={(on) => set({ keep: on ? [...setup.keep, w.id] : setup.keep.filter((id) => id !== w.id) })}
              />
            ))}
          </fieldset>
        )}
        <Choice
          label={weekly.length ? "Training days in total" : "Training days a week"}
          options={Array.from({ length: MOST_DAYS }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
          value={setup.days}
          onChange={(days) => set({ days })}
        />
      </Disclosure>
      <Disclosure title="Time available" summary={`${setup.minutes} min a session`}>
        <NumberField label="Minutes a session, warm-up included" suffix="min" min={20} max={120} value={setup.minutes} onSave={(minutes) => set({ minutes })} />
      </Disclosure>
      <Disclosure title="Fitness level" summary={list(LEVELS, [setup.level], "")}>
        <Choice label="Level" hideLabel options={LEVELS} value={setup.level} onChange={(level) => set({ level })} />
      </Disclosure>
      <Disclosure title="Current limitations" startOpen={open} summary={list(LIMITS, setup.limits, "None") + (setup.limit_note ? " · note" : "")}>
        <ChoiceMany label="Go easy on" options={LIMITS} value={setup.limits} onChange={(limits) => set({ limits })} />
        <TextField label="Anything else to remember" value={setup.limit_note} onSave={(limit_note) => set({ limit_note })} />
        <p className="muted small">
          The plan leaves out movements that load these areas. The note is for you and isn’t read by the coach. New
          or worsening pain is for a doctor or physical therapist, not a plan.
        </p>
      </Disclosure>
      <Disclosure title="Nutrition focus" summary={NUTRITION[setup.nutrition].label}>
        <Choice label="Nutrition focus" hideLabel options={FOODS} value={setup.nutrition} onChange={(nutrition) => set({ nutrition })} />
      </Disclosure>
    </div>
  );
}
