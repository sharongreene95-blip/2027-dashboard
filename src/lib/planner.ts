import { timeLabel } from "./dates";

/** Anything with a place in the day: an event, or a habit or workout being planned. */
export interface Block {
  id: string;
  title: string;
  category: string;
  date: string;
  start_min: number;
  duration_min: number;
}

export const endOf = (b: Pick<Block, "start_min" | "duration_min">) => b.start_min + b.duration_min;

export const timeRange = (b: Pick<Block, "start_min" | "duration_min">) =>
  `${timeLabel(b.start_min)} – ${timeLabel(endOf(b))}`;

const byStart = (a: Block, b: Block) => a.start_min - b.start_min || b.duration_min - a.duration_min;

export interface Placed<T extends Block> {
  block: T;
  lane: number;
  lanes: number;
}

/** Shares a day column's width between overlapping blocks. */
export function placeBlocks<T extends Block>(blocks: T[], minHeightMin = 20): Placed<T>[] {
  const placed: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let laneEnds: number[] = [];
  const close = () => {
    for (const p of group) p.lanes = laneEnds.length;
    group = [];
    laneEnds = [];
  };
  for (const block of [...blocks].sort(byStart)) {
    if (laneEnds.every((end) => end <= block.start_min)) close();
    const free = laneEnds.findIndex((end) => end <= block.start_min);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = block.start_min + Math.max(block.duration_min, minHeightMin);
    const item = { block, lane, lanes: 1 };
    group.push(item);
    placed.push(item);
  }
  close();
  return placed;
}

/**
 * Pairs of blocks that overlap. Two habits set to the same start are treated as done
 * together on purpose, like an audiobook on a morning walk.
 */
export function findConflicts(blocks: Block[]): [Block, Block][] {
  const sorted = [...blocks].sort((a, b) => a.date.localeCompare(b.date) || byStart(a, b));
  const found: [Block, Block][] = [];
  sorted.forEach((a, i) => {
    for (const b of sorted.slice(i + 1)) {
      if (b.date !== a.date || b.start_min >= endOf(a)) break;
      const together =
        a.category === "habit" && b.category === "habit" && a.start_min === b.start_min;
      // Two outside events are not this app's to sort out.
      const outside = a.category === "calendar" && b.category === "calendar";
      if (!together && !outside) found.push([a, b]);
    }
  });
  return found;
}

/** Quick things such as filling a water jug don't make a day feel full. */
const QUICK_MIN = 10;
export const isQuick = (b: Pick<Block, "duration_min">) => b.duration_min <= QUICK_MIN;

export const FULL_DAY_COUNT = 6;
const FULL_DAY_MINUTES = 6 * 60;

export function isFullDay(blocks: Block[]): boolean {
  const real = blocks.filter((b) => !isQuick(b));
  const minutes = real.reduce((sum, b) => sum + b.duration_min, 0);
  return real.length >= FULL_DAY_COUNT || minutes >= FULL_DAY_MINUTES;
}

export interface Simplification {
  id: string;
  reason: string;
}

/**
 * Up to three blocks that would ease the week most if dropped. Only habits and
 * workouts are offered; appointments and family time are never touched.
 */
export function simplifyIdeas(blocks: Block[], limit = 3): Simplification[] {
  const ideas = new Map<string, { reason: string; weight: number }>();
  const canDrop = (b: Block) => b.category === "habit" || b.category === "workout";
  const add = (b: Block, reason: string, weight: number) => {
    if (canDrop(b) && !ideas.has(b.id)) ideas.set(b.id, { reason, weight });
  };
  for (const [a, b] of findConflicts(blocks)) {
    const drop = canDrop(a) && (!canDrop(b) || a.duration_min < b.duration_min) ? a : b;
    add(drop, `Overlaps ${(drop === a ? b : a).title}`, 1000);
  }
  for (const date of new Set(blocks.map((b) => b.date))) {
    const day = blocks.filter((b) => b.date === date);
    if (!isFullDay(day)) continue;
    const longest = day
      .filter((b) => canDrop(b) && !ideas.has(b.id))
      .sort((a, b) => b.duration_min - a.duration_min)[0];
    if (longest) add(longest, "This day is full", day.length);
  }
  return [...ideas]
    .sort(([, a], [, b]) => b.weight - a.weight)
    .slice(0, limit)
    .map(([id, { reason }]) => ({ id, reason }));
}
