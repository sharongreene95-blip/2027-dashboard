/**
 * Wall-clock date helpers. A day is a "YYYY-MM-DD" string and a time is minutes
 * after midnight, so 6:00 AM stays 6:00 AM whatever time zone the device is in.
 */
const DAY_MS = 86_400_000;

const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function localDay(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const localMinute = (now = new Date()) => now.getHours() * 60 + now.getMinutes();

export const addDays = (day: string, count: number) => fromUtc(toUtc(day) + count * DAY_MS);

/** 0 = Monday … 6 = Sunday. */
export const weekday = (day: string) => (new Date(toUtc(day)).getUTCDay() + 6) % 7;

export const weekStart = (day: string) => addDays(day, -weekday(day));

export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

export function addMonths(month: string, count: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 10);
}

/** From Friday on, a Sunday Reset plans the coming week; before that, the current one. */
export const resetWeek = (today: string) =>
  weekday(today) >= 4 ? addDays(weekStart(today), 7) : weekStart(today);

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(toUtc(day));

export const shortWeekday = (day: string) => format(day, { weekday: "short" });
export const longDay = (day: string) =>
  format(day, { weekday: "long", month: "long", day: "numeric" });
export const shortDate = (day: string) => format(day, { month: "short", day: "numeric" });
export const monthName = (month: string) => format(month, { month: "long" });
export const monthLabel = (month: string) => format(month, { month: "long", year: "numeric" });

export const weekLabel = (start: string) => `${shortDate(start)} – ${shortDate(addDays(start, 6))}`;

export function timeLabel(minute: number): string {
  const m = minute % 1440;
  const hour = Math.floor(m / 60);
  return `${hour % 12 || 12}:${String(m % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export const hourLabel = (minute: number) => timeLabel(minute).replace(":00", "");

/** Values for <input type="time">. */
export const toTimeInput = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export function fromTimeInput(value: string): number | null {
  const match = /^(\d\d):(\d\d)/.exec(value);
  if (!match) return null;
  const minute = Number(match[1]) * 60 + Number(match[2]);
  return minute < 1440 ? minute : null;
}
