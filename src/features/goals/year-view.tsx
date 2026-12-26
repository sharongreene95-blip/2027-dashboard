"use client";

import { AddLine, ConfirmButton, Disclosure, plural, Tag, TextField } from "@/components/ui";
import { addArea } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { AnnualArea, Milestone } from "@/data/schema";
import { addMonths, monthLabel, monthOf } from "@/lib/dates";

export function YearView() {
  const { store, data, today } = useDashboard();
  const areas = [...data.annual_areas].sort((a, b) => a.sort - b.sort);
  // Near the end of a year, new areas are for the next one.
  const year = Number(addMonths(monthOf(today), 1).slice(0, 4));
  return (
    <>
      {areas.map((area) => (
        <Disclosure key={area.id} title={area.name} summary={area.vision ? undefined : "Describe success when you’re ready"}>
          <Area area={area} />
        </Disclosure>
      ))}
      <AddLine label="Add an area" onAdd={(name) => addArea(store, year, name, areas.length)} />
    </>
  );
}

function Area({ area }: { area: AnnualArea }) {
  const { store, data, today } = useDashboard();
  const goals = data.monthly_goals.filter((g) => g.area_id === area.id);
  const milestones = data.milestones.filter((m) => m.area_id === area.id);
  const now = monthOf(today);
  const months = [...new Set([...goals, ...milestones].map((x) => x.month))].sort();
  const upcoming = months.filter((m) => m >= now);
  const past = months.filter((m) => m < now).reverse();
  const add = (month: string) => (title: string) =>
    store.insert("milestones", { area_id: area.id, month, title, status: "draft" });

  const listMonth = (month: string) => (
    <div key={month} className="stack tight">
      <h4>{monthLabel(month)}</h4>
      {goals
        .filter((g) => g.month === month)
        .map((g) => (
          <p key={g.id} className="line">
            {g.title} <Tag kind={g.status} />
          </p>
        ))}
      {milestones
        .filter((m) => m.month === month)
        .map((m) => (
          <MilestoneRow key={m.id} milestone={m} />
        ))}
    </div>
  );

  return (
    <>
      <TextField label="Area" required value={area.name} onSave={(name) => store.update("annual_areas", area.id, { name: name.trim() })} />
      <TextField
        label="What does success look like?"
        multiline
        value={area.vision}
        onSave={(vision) => store.update("annual_areas", area.id, { vision })}
      />
      {upcoming.map(listMonth)}
      <AddLine label={`Milestone for ${monthLabel(now)}`} onAdd={add(now)} />
      <AddLine label={`Milestone for ${monthLabel(addMonths(now, 1))}`} onAdd={add(addMonths(now, 1))} />
      <p className="muted small">New milestones are drafts until you approve them in Sunday Reset.</p>
      {past.length > 0 && (
        <Disclosure title="History" summary={plural(past.length, "month")}>
          {past.map(listMonth)}
        </Disclosure>
      )}
    </>
  );
}

function MilestoneRow({ milestone }: { milestone: Milestone }) {
  const { store } = useDashboard();
  const { id, title, status } = milestone;
  return (
    <Disclosure title={title} tag={<Tag kind={status} />}>
      <TextField label="Milestone" required value={title} onSave={(t) => store.update("milestones", id, { title: t.trim() })} />
      <div className="row">
        {status === "draft" ? (
          <button onClick={() => store.update("milestones", id, { status: "active" })}>Approve</button>
        ) : (
          <button onClick={() => store.update("milestones", id, { status: status === "done" ? "active" : "done" })}>
            {status === "done" ? "Not done yet" : "Mark done"}
          </button>
        )}
        <ConfirmButton question="Remove this milestone?" confirm="Remove" onConfirm={() => store.remove("milestones", id)}>
          Remove
        </ConfirmButton>
      </div>
    </Disclosure>
  );
}
