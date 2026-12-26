import ICAL from "ical.js";
import type { ImportedEvent } from "@/data/schema";
import { addDays, localDay, localMinute } from "../dates";

export interface ParsedCalendar {
  name: string;
  events: ImportedEvent[];
}

const DAY_MIN = 1440;
/** Stops a broken "repeats forever" rule from running forever. */
const MOST_REPEATS = 5000;

const dayOf = (time: ICAL.Time) =>
  `${String(time.year).padStart(4, "0")}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;

/** Reads one calendar file, keeping what falls between two days (both included). */
export function parseIcs(text: string, fallbackName: string, from: string, through: string): ParsedCalendar {
  let root: ICAL.Component;
  try {
    root = new ICAL.Component(ICAL.parse(text));
  } catch {
    throw new Error("That file isn’t a calendar this app can read.");
  }
  if (root.name !== "vcalendar") throw new Error("That file isn’t a calendar this app can read.");
  for (const zone of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);

  const events: ImportedEvent[] = [];
  const add = (title: string, start: ICAL.Time, end: ICAL.Time) => {
    for (const part of split(start, end)) {
      if (part.date >= from && part.date <= through) events.push({ title, ...part });
    }
  };
  const all = root.getAllSubcomponents("vevent");
  const uid = (c: ICAL.Component) => String(c.getFirstPropertyValue("uid") ?? "");
  const cancelled = (c: ICAL.Component) => c.getFirstPropertyValue("status") === "CANCELLED";
  const repeating = new Set(all.filter((c) => c.hasProperty("rrule") || c.hasProperty("rdate")).map(uid));

  for (const component of all) {
    // A changed occurrence is read together with the event it belongs to.
    if (component.hasProperty("recurrence-id") && repeating.has(uid(component))) continue;
    if (cancelled(component) || !component.hasProperty("dtstart")) continue;
    const event = new ICAL.Event(component);
    const title = (item: ICAL.Event) => item.summary?.trim() || "Busy";
    if (!event.isRecurring()) {
      add(title(event), event.startDate, event.endDate);
      continue;
    }
    const repeats = event.iterator();
    for (let i = 0; i < MOST_REPEATS; i++) {
      const next = repeats.next();
      // A day of slack covers calendars from other time zones.
      if (!next || dayOf(next) > addDays(through, 1)) break;
      const { item, startDate, endDate } = event.getOccurrenceDetails(next);
      if (!cancelled(item.component)) add(title(item), startDate, endDate);
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.start_min - b.start_min || a.title.localeCompare(b.title));
  return { name: String(root.getFirstPropertyValue("x-wr-calname") ?? "").trim() || fallbackName, events };
}

/** Turns a start and end into one piece per day, in this device's time zone. */
function split(start: ICAL.Time, end: ICAL.Time): Omit<ImportedEvent, "title">[] {
  if (start.isDate) {
    const last = addDays(dayOf(end), -1);
    const days = [];
    for (let day = dayOf(start); day === dayOf(start) || day <= last; day = addDays(day, 1)) {
      days.push({ date: day, start_min: 0, duration_min: 0 });
    }
    return days;
  }
  const [a, b] = [start.toJSDate(), end.toJSDate()];
  const [firstDay, lastDay] = [localDay(a), localDay(b)];
  const parts = [];
  for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
    const from = day === firstDay ? localMinute(a) : 0;
    const to = day === lastDay ? localMinute(b) : DAY_MIN;
    if (from === 0 && to === DAY_MIN) parts.push({ date: day, start_min: 0, duration_min: 0 });
    // An event with no length still deserves a visible block.
    else if (to > from || day === firstDay) parts.push({ date: day, start_min: from, duration_min: Math.max(5, to - from) });
  }
  return parts;
}
