"use client";

import { useState } from "react";
import { ConfirmButton, Disclosure, plural } from "@/components/ui";
import { saveCalendar } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import { addDays, addMonths, monthOf, shortDate } from "@/lib/dates";

const MONTHS_AHEAD = 12;

/** Copies in calendar files. The app has no way to change the calendar they came from. */
export function Calendars() {
  const { store, data, today } = useDashboard();
  const [message, setMessage] = useState("");

  async function read(files: File[]) {
    setMessage("Reading…");
    try {
      // Only loaded when needed, to keep the app quick to open.
      const [{ parseIcs }, { isZip, unzip }] = await Promise.all([
        import("@/lib/calendar/ics"),
        import("@/lib/calendar/zip"),
      ]);
      const from = addMonths(monthOf(today), -1);
      const through = addDays(addMonths(monthOf(today), MONTHS_AHEAD), -1);
      const parsed = [];
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const texts = isZip(bytes)
          ? await unzip(bytes, /\.ics$/i)
          : [{ name: file.name, text: new TextDecoder().decode(bytes) }];
        if (!texts.length) throw new Error("There is no calendar in that file.");
        for (const { name, text } of texts) {
          parsed.push(parseIcs(text, name.replace(/^.*\//, "").replace(/\.ics$/i, ""), from, through));
        }
      }
      for (const { name, events } of parsed) saveCalendar(store, { name, events, imported_on: today, through });
      const count = parsed.reduce((sum, c) => sum + c.events.length, 0);
      setMessage(`Imported ${plural(count, "event")} from ${plural(parsed.length, "calendar")}.`);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  return (
    <>
      <p>
        See your Google Calendar next to your plan. This is a copy, not a live connection: it changes only when you import
        again. Your calendar itself is never touched.
      </p>
      {data.calendars.map((c) => (
        <div className="line" key={c.id}>
          <p>
            {c.name}
            <small>
              {plural(c.events.length, "event")} · copied {shortDate(c.imported_on)}
            </small>
          </p>
          <ConfirmButton
            question="Remove this copy? Your real calendar stays as it is."
            confirm="Remove"
            onConfirm={() => store.remove("calendars", c.id)}
          >
            Remove
          </ConfirmButton>
        </div>
      ))}
      <label className="field">
        <span>Calendar file, .ics or .zip</span>
        <input
          type="file"
          multiple
          accept=".ics,.zip,text/calendar,application/zip"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void read(files);
          }}
        />
      </label>
      <p role="status">{message}</p>
      <Disclosure title="How to get the file from Google">
        <ol>
          <li>On a computer, open calendar.google.com. The phone app can’t export.</li>
          <li>Select the gear, then Settings, then Import &amp; export.</li>
          <li>Select Export. A .zip file downloads.</li>
          <li>Choose that file here. No need to open it first.</li>
        </ol>
        <p className="muted small">
          Import it on one device and it syncs to the others. Event names and times are saved with your private data;
          guests, notes and links are left out.
        </p>
      </Disclosure>
    </>
  );
}
