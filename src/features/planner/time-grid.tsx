"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { updateEvent } from "@/data/actions";
import { useDashboard } from "@/data/provider";
import type { PlannerEvent } from "@/data/schema";
import { hourLabel, localMinute, longDay, shortWeekday, timeLabel } from "@/lib/dates";
import { endOf, isQuick, placeBlocks, timeRange } from "@/lib/planner";

const HOUR_PX = 60;
const SNAP_MIN = 15;
const DRAG_AFTER_PX = 5;

interface Drag {
  event: PlannerEvent;
  date: string;
  start_min: number;
}

export function TimeGrid({
  days,
  events,
  onAdd,
  onOpen,
}: {
  days: string[];
  events: PlannerEvent[];
  onAdd: (date: string, startMin: number) => void;
  onOpen: (event: PlannerEvent) => void;
}) {
  const { store, prefs, today } = useDashboard();
  const scroller = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const now = useMinute();

  // Hours outside the usual day appear only when something is there.
  const from = Math.floor(Math.min(prefs.day_start, ...events.map((e) => e.start_min)) / 60);
  const to = Math.ceil(Math.max(prefs.day_end, ...events.map(endOf)) / 60);
  const hours = Array.from({ length: to - from }, (_, i) => (from + i) * 60);
  const top = (minute: number) => ((minute - from * 60) / 60) * HOUR_PX;

  const hasToday = days.includes(today);
  const firstLook = hasToday ? now : Math.min(...events.map((e) => e.start_min), 8 * 60);
  const initialTop = useRef(top(firstLook - 60));
  useLayoutEffect(() => {
    scroller.current!.scrollTop = Math.max(0, initialTop.current);
  }, []);

  /** Mouse only. On a touch screen dragging would fight with scrolling, so tap to edit. */
  function startDrag(down: React.PointerEvent, event: PlannerEvent) {
    if (down.pointerType !== "mouse" || down.button !== 0) return;
    const { clientX, clientY } = down;
    const startScroll = scroller.current!.scrollTop;
    let current: Drag | null = null;
    const move = (e: PointerEvent) => {
      if (!current && Math.hypot(e.clientX - clientX, e.clientY - clientY) < DRAG_AFTER_PX) return;
      const box = columns.current!.getBoundingClientRect();
      const column = Math.floor(((e.clientX - box.left) / box.width) * days.length);
      const moved = e.clientY - clientY + scroller.current!.scrollTop - startScroll;
      const minute = Math.round((event.start_min + (moved / HOUR_PX) * 60) / SNAP_MIN) * SNAP_MIN;
      current = {
        event,
        date: days[Math.max(0, Math.min(days.length - 1, column))],
        start_min: Math.max(from * 60, Math.min(minute, to * 60 - event.duration_min)),
      };
      setDrag(current);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", cancel);
      setDrag(null);
    };
    const drop = () => {
      stop();
      if (!current) return;
      // Letting go also clicks; don't open the editor for that.
      const swallow = (e: MouseEvent) => e.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }));
      updateEvent(store, event, { date: current.date, start_min: current.start_min });
    };
    const cancel = (e: KeyboardEvent) => e.key === "Escape" && stop();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", cancel);
  }

  const shown = events.map((e) =>
    drag?.event.id === e.id ? { ...e, date: drag.date, start_min: drag.start_min } : e,
  );

  return (
    <div className="grid-scroll" ref={scroller} data-single={days.length === 1}>
      <div className="grid" style={{ "--days": days.length } as React.CSSProperties}>
        {days.length > 1 && (
          <div className="grid-days">
            <span />
            {days.map((day) => (
              <span key={day} data-today={day === today}>
                {shortWeekday(day)} <b>{Number(day.slice(8))}</b>
              </span>
            ))}
          </div>
        )}
        <div className="grid-body" style={{ height: hours.length * HOUR_PX }}>
          <div className="grid-hours" aria-hidden>
            {hours.map((h) => (
              <span key={h} style={{ top: top(h) }}>
                {hourLabel(h)}
              </span>
            ))}
          </div>
          <div className="grid-columns" ref={columns}>
            {days.map((day) => (
              <div className="grid-column" key={day} data-today={day === today} role="group" aria-label={longDay(day)}>
                {hours.map((h) => (
                  // "Add event" does the same from the keyboard, without 100 stops.
                  <button
                    key={h}
                    tabIndex={-1}
                    className="cell"
                    style={{ top: top(h), height: HOUR_PX }}
                    aria-label={`Add at ${timeLabel(h)}, ${longDay(day)}`}
                    onClick={() => onAdd(day, h)}
                  />
                ))}
                {day === today && now >= from * 60 && now < to * 60 && (
                  <div className="now" style={{ top: top(now) }} aria-hidden />
                )}
                {placeBlocks(shown.filter((e) => e.date === day)).map(({ block, lane, lanes }) => (
                  <EventBlock
                    key={block.id}
                    event={block}
                    dragging={drag?.event.id === block.id}
                    style={{
                      top: top(block.start_min),
                      height: Math.max(20, (block.duration_min / 60) * HOUR_PX) - 2,
                      left: `${(lane / lanes) * 100}%`,
                      width: `calc(${100 / lanes}% - 3px)`,
                    }}
                    onPointerDown={(e) => startDrag(e, block)}
                    onOpen={() => onOpen(events.find((e) => e.id === block.id)!)}
                    onDone={(done) => store.update("events", block.id, { done })}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function EventBlock({
  event,
  dragging,
  style,
  onPointerDown,
  onOpen,
  onDone,
}: {
  event: PlannerEvent;
  dragging: boolean;
  style: React.CSSProperties;
  onPointerDown: (e: React.PointerEvent) => void;
  onOpen: () => void;
  onDone: (done: boolean) => void;
}) {
  return (
    <div className="block-slot" style={style}>
      <div
        className={`block block-${event.category}`}
        data-done={event.done}
        data-quick={isQuick(event)}
        data-dragging={dragging}
        onPointerDown={onPointerDown}
      >
        <input
          type="checkbox"
          aria-label={`${event.title} done`}
          checked={event.done}
          onChange={(e) => onDone(e.target.checked)}
        />
        <button onClick={onOpen} title={`${event.title}, ${timeRange(event)}`}>
          <span className="block-name">{event.title}</span>
          {event.duration_min >= 45 && <small aria-hidden>{timeLabel(event.start_min)}</small>}
          <span className="sr-only">, {timeRange(event)}</span>
        </button>
      </div>
    </div>
  );
}

function useMinute() {
  const [minute, setMinute] = useState(() => localMinute());
  useEffect(() => {
    const timer = setInterval(() => setMinute(localMinute()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return minute;
}
