import { deflateRawSync } from "node:zlib";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { parseIcs } from "@/lib/calendar/ics";
import { isZip, unzip } from "@/lib/calendar/zip";
import { findConflicts } from "@/lib/planner";

beforeAll(() => {
  vi.stubEnv("TZ", "America/Los_Angeles");
});

const NEW_YORK = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`;
const file = (...events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:Family", NEW_YORK, ...events.map((e) => `BEGIN:VEVENT\n${e}\nEND:VEVENT`), "END:VCALENDAR"]
    .join("\n").replace(/\n/g, "\r\n");
const read = (...events: string[]) =>
  parseIcs(file(...events), "file", "2027-01-01", "2027-03-31").events.map((e) => [e.title, e.date, e.start_min, e.duration_min]);

describe("calendar files", () => {
  it("shows times in this device's time zone", () => {
    expect(read("UID:1\nSUMMARY:Call\\, short\nDTSTART:20270105T180000Z\nDTEND:20270105T183000Z")).toEqual([["Call, short", "2027-01-05", 600, 30]]);
    expect(read("UID:2\nSUMMARY:East\nDTSTART;TZID=America/New_York:20270105T120000\nDURATION:PT1H")).toEqual([["East", "2027-01-05", 540, 60]]);
  });
  it("repeats events, minus skipped, moved and cancelled ones, across the clock change", () => {
    const events = read(
      "UID:r\nSUMMARY:Practice\nDTSTART;TZID=America/New_York:20270301T200000\nDTEND;TZID=America/New_York:20270301T210000\nRRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=5\nEXDATE;TZID=America/New_York:20270308T200000",
      "UID:r\nSUMMARY:Practice (moved)\nRECURRENCE-ID;TZID=America/New_York:20270315T200000\nDTSTART;TZID=America/New_York:20270316T200000\nDTEND;TZID=America/New_York:20270316T210000",
      "UID:r\nSTATUS:CANCELLED\nRECURRENCE-ID;TZID=America/New_York:20270322T200000\nDTSTART;TZID=America/New_York:20270322T200000\nDTEND;TZID=America/New_York:20270322T210000",
    );
    expect(events).toEqual([
      ["Practice", "2027-03-01", 1020, 60], ["Practice (moved)", "2027-03-16", 1020, 60], ["Practice", "2027-03-29", 1020, 60],
    ]);
  });
  it("splits long events by day, and keeps all-day ones apart", () => {
    expect(read("UID:a\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20270110\nDTEND;VALUE=DATE:20270112")).toEqual([["Trip", "2027-01-10", 0, 0], ["Trip", "2027-01-11", 0, 0]]);
    expect(read("UID:b\nSUMMARY:Night shift\nDTSTART:20270111T060000Z\nDTEND:20270111T140000Z")).toEqual([["Night shift", "2027-01-10", 1320, 120], ["Night shift", "2027-01-11", 0, 360]]);
    expect(read("UID:c\nSUMMARY:Rent\nDTSTART;VALUE=DATE:20200101\nRRULE:FREQ=MONTHLY").map((e) => e[1])).toEqual(["2027-01-01", "2027-02-01", "2027-03-01"]);
  });
  it("ignores what's cancelled or out of range, and refuses other files", () => {
    expect(read("UID:x\nSTATUS:CANCELLED\nDTSTART:20270105T180000Z", "UID:y\nDTSTART:20250105T180000Z")).toEqual([]);
    expect(() => parseIcs("hello", "x", "2027-01-01", "2027-02-01")).toThrow(/isn’t a calendar/);
  });
  it("opens a zip, compressed or not", async () => {
    const text = file("UID:1\nSUMMARY:Zipped\nDTSTART:20270105T180000Z\nDTEND:20270105T190000Z");
    for (const pack of [true, false]) {
      const bytes = zip([["family.ics", text], ["readme.txt", "no"]], pack);
      expect(isZip(bytes)).toBe(true);
      const files = await unzip(bytes, /\.ics$/);
      expect(files).toEqual([{ name: "family.ics", text }]);
    }
  });
  it("flags plans that overlap it, but not the calendar's own overlaps", () => {
    const at = (id: string, category: string) => ({ id, title: id, category, date: "2027-01-05", start_min: 600, duration_min: 60 });
    expect(findConflicts([at("a", "calendar"), at("b", "calendar"), at("run", "workout")])).toHaveLength(2);
  });
});

/** The smallest zip that a reader should accept. */
function zip(files: [string, string][], deflate: boolean): Uint8Array<ArrayBuffer> {
  const body: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text);
    const data = deflate ? deflateRawSync(raw) : raw;
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(deflate ? 8 : 0, 4);
    shared.writeUInt32LE(data.length, 14);
    shared.writeUInt32LE(raw.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04"), shared, Buffer.from(name), data]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from("PK\x01\x02"), Buffer.from([20, 0]), shared, tail, Buffer.from(name)]));
    body.push(local);
    offset += local.length;
  }
  const listing = Buffer.concat(directory);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4);
  end.writeUInt16LE(files.length, 6);
  end.writeUInt32LE(listing.length, 8);
  end.writeUInt32LE(offset, 12);
  return new Uint8Array(Buffer.concat([...body, listing, Buffer.from("PK\x05\x06"), end]));
}
