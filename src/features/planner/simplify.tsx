"use client";

import { useState } from "react";
import { Check, Panel, plural } from "@/components/ui";
import { useNotice } from "@/components/undo";
import { removeEvent, restoreEvent } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { timedBlocks } from "@/lib/calendar/blocks";
import { shortWeekday, timeLabel, weekDays } from "@/lib/dates";
import { type Block, simplifyIdeas } from "@/lib/planner";

/** Offers a few things to let go of. Nothing changes until the person says so. */
export function SimplifyList({
  blocks,
  canDrop = () => true,
  onDrop,
}: {
  /** Everything in the week, so overlaps with fixed plans are noticed. */
  blocks: Block[];
  canDrop?: (block: Block) => boolean;
  onDrop: (ids: string[]) => void;
}) {
  const ideas = simplifyIdeas(blocks).filter((i) => canDrop(blocks.find((b) => b.id === i.id)!));
  const [keep, setKeep] = useState<string[]>([]);
  if (!ideas.length) {
    return <p>Nothing overlaps and no day is overfull. This week looks manageable as it is.</p>;
  }
  const chosen = ideas.filter((i) => !keep.includes(i.id)).map((i) => i.id);
  return (
    <div className="stack">
      <p>Letting go of these would help most. Uncheck anything you want to keep.</p>
      {ideas.map(({ id, reason }) => {
        const block = blocks.find((b) => b.id === id)!;
        return (
          <Check
            key={id}
            checked={!keep.includes(id)}
            onChange={(on) => setKeep(on ? keep.filter((k) => k !== id) : [...keep, id])}
            label={
              <>
                {block.title}, {shortWeekday(block.date)} {timeLabel(block.start_min)}
                <small>{reason}</small>
              </>
            }
          />
        );
      })}
      <button disabled={!chosen.length} onClick={() => onDrop(chosen)}>
        Take {plural(chosen.length, "thing")} off this week
      </button>
    </div>
  );
}

export function SimplifyPanel({ week, onClose }: { week: string; onClose: () => void }) {
  const { store, data, today } = useDashboard();
  const notify = useNotice();
  const days = weekDays(week);
  const left = data.events.filter((e) => days.includes(e.date) && e.date >= today && !e.done);
  return (
    <Panel title="Simplify my week" size="small" onClose={onClose}>
      <SimplifyList
        blocks={[...left, ...timedBlocks(data.calendars, days)]}
        onDrop={(ids) => {
          const dropped = left.filter((e) => ids.includes(e.id));
          dropped.forEach((e) => removeEvent(store, e));
          notify({
            text: `Took ${plural(dropped.length, "thing")} off your week.`,
            undo: () => dropped.forEach((e) => restoreEvent(store, e)),
          });
          onClose();
        }}
      />
    </Panel>
  );
}
