"use client";

import { useState } from "react";

export interface ChartPoint {
  short: string;
  full: string;
  value: number | null;
}

const WIDTH = 420;
const HEIGHT = 190;
const LEFT = 44;
const RIGHT = 12;
const TOP = 22;
const BOTTOM = 26;
const FLOOR = HEIGHT - BOTTOM;

const STEPS = [1, 2, 2.5, 5, 10];
const say = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Round numbers around the data. Bars start at zero; lines zoom to their range. */
function ticksFor(values: number[], fromZero: boolean): number[] {
  const low = fromZero ? 0 : Math.min(...values);
  const high = Math.max(...values, low + (fromZero ? 1 : 2));
  const rough = (high - low) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, power * STEPS.find((s) => s * power >= rough)!);
  const start = Math.floor(low / step) * step;
  const count = Math.ceil((high - start) / step);
  return Array.from({ length: count + 1 }, (_, i) => start + i * step);
}

/** One measure over a few weeks. Tap, hover or use the arrow keys to read a week. */
export function TrendChart({
  label,
  form,
  points,
  scale,
}: {
  label: string;
  form: "bar" | "line";
  points: ChartPoint[];
  /** Fixed ends, for ratings. */
  scale?: [number, number];
}) {
  const [active, setActive] = useState<number | null>(null);
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const ticks = scale ? Array.from({ length: scale[1] - scale[0] + 1 }, (_, i) => scale[0] + i) : ticksFor(values, form === "bar");
  const [min, max] = [ticks[0], ticks[ticks.length - 1]];
  const slot = (WIDTH - LEFT - RIGHT) / points.length;
  const x = (i: number) => LEFT + slot * (i + 0.5);
  const y = (value: number) => FLOOR - ((value - min) / (max - min)) * (FLOOR - TOP);
  const last = points.findLastIndex((p) => p.value !== null);
  const shown = active ?? last;
  const bar = Math.min(24, slot - 8);

  // A week with nothing logged breaks the line.
  const path = points
    .map((p, i) => (p.value === null ? "" : `${i && points[i - 1].value !== null ? "L" : "M"}${x(i)} ${y(p.value)}`))
    .join("");
  const move = (by: number) => setActive(Math.max(0, Math.min(points.length - 1, shown + by)));

  return (
    <figure className="chart">
      <p className="chart-read" aria-live="polite">
        <strong>{points[shown].value === null ? "Nothing logged" : say(points[shown].value)}</strong> {points[shown].full}
      </p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${label}. Use the arrow keys to read each week.`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(t)} y2={y(t)} />
            <text x={LEFT - 8} y={y(t) + 4} textAnchor="end">
              {say(t)}
            </text>
          </g>
        ))}
        {form === "line" && <line className="chart-cross" x1={x(shown)} x2={x(shown)} y1={TOP} y2={FLOOR} />}
        {form === "line" && <path className="chart-line" d={path} />}
        {points.map((p, i) => {
          if (p.value === null) return null;
          if (form === "line") return <circle key={i} className="chart-dot" cx={x(i)} cy={y(p.value)} r={i === shown ? 5.5 : 4} />;
          const height = FLOOR - y(p.value);
          const r = Math.min(4, height);
          return (
            <path
              key={i}
              className="chart-bar"
              data-active={i === shown}
              d={`M${x(i) - bar / 2} ${FLOOR}v${r - height}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${height - r}z`}
            />
          );
        })}
        {points.map((p, i) => (
          <g key={p.full}>
            {i % 2 === points.length % 2 ? null : (
              <text x={x(i)} y={HEIGHT - 8} textAnchor="middle">
                {p.short}
              </text>
            )}
            <rect x={x(i) - slot / 2} y={0} width={slot} height={HEIGHT} fill="transparent" onPointerEnter={() => setActive(i)} onClick={() => setActive(i)} />
          </g>
        ))}
      </svg>
      <details>
        <summary>Show as a table</summary>
        <table>
          <tbody>
            {points.map((p) => (
              <tr key={p.full}>
                <th scope="row">{p.full}</th>
                <td>{p.value === null ? "–" : say(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
