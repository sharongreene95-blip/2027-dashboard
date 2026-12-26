import type { ImportedCalendar } from "@/data/schema";
import type { Block } from "../planner";

/** An event from an imported calendar. It can be seen and planned around, never changed. */
export interface CalendarBlock extends Block {
  category: "calendar";
  calendar: string;
}

function blocks(calendars: ImportedCalendar[], days: string[], allDay: boolean): CalendarBlock[] {
  return calendars.flatMap((c) =>
    c.events.flatMap((e, i) =>
      days.includes(e.date) && (e.duration_min === 0) === allDay
        ? { ...e, id: `${c.id}:${i}`, category: "calendar" as const, calendar: c.name }
        : [],
    ),
  );
}

export const timedBlocks = (calendars: ImportedCalendar[], days: string[]) => blocks(calendars, days, false);
export const allDayBlocks = (calendars: ImportedCalendar[], days: string[]) => blocks(calendars, days, true);
