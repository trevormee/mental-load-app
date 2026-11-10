/**
 * Geometry for the goal progress chart: readings vs. the target path. Pure and tested.
 * Points are: the starting value (baseline, or first reading) then each later reading.
 */
import type { Goal, GoalSummary } from "./goals";

export interface ChartPoint {
  label: string;
  value: number;
  /** Where the target says this reading should be (null for the start). */
  expected: number | null;
  met: boolean | null;
  x: number;
  y: number;
  /** y of `expected` (null for the start). */
  ey: number | null;
}

export interface ChartGeometry {
  width: number;
  height: number;
  points: ChartPoint[];
  /** For "maintain": the allowed band [low, high] in y coordinates. */
  band: { yTop: number; yBottom: number } | null;
  yTicks: { value: number; y: number }[];
}

export function goalChart(
  goal: Goal,
  summary: GoalSummary,
  labelOf: (periodStart: string) => string,
  dims = { width: 480, height: 200, padX: 48, padTop: 14, padBottom: 30 },
): ChartGeometry | null {
  if (summary.start === null || summary.rows.length === 0) return null;
  const start = summary.start;
  const sign = goal.direction === "decrease" ? -1 : 1;

  type Raw = Omit<ChartPoint, "x" | "y" | "ey">;
  const raw: Raw[] = [];
  const hasBaseline = goal.baselineValue !== null;
  if (hasBaseline) raw.push({ label: "Start", value: start, expected: null, met: null });
  let periods = 0;
  for (const r of summary.rows) {
    if (r.met === null) {
      raw.push({ label: labelOf(r.periodStart), value: r.value, expected: null, met: null });
      continue;
    }
    periods += r.periods;
    const expected = goal.direction === "maintain" ? start : start + sign * goal.targetValue * periods;
    raw.push({ label: labelOf(r.periodStart), value: r.value, expected, met: r.met });
  }

  const values = raw.flatMap((p) => [p.value, ...(p.expected !== null ? [p.expected] : [])]);
  if (goal.direction === "maintain") values.push(start - goal.targetValue, start + goal.targetValue);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.1;
  lo -= pad;
  hi += pad;

  const { width, height, padX, padTop, padBottom } = dims;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const y = (v: number) => padTop + ((hi - v) / (hi - lo)) * plotH;
  const x = (i: number) => (raw.length === 1 ? padX + plotW / 2 : padX + (i / (raw.length - 1)) * plotW);

  const points = raw.map((p, i) => ({ ...p, x: x(i), y: y(p.value), ey: p.expected === null ? null : y(p.expected) }));
  const band = goal.direction === "maintain" ? { yTop: y(start + goal.targetValue), yBottom: y(start - goal.targetValue) } : null;
  const yTicks = [hi - pad, (hi + lo) / 2, lo + pad].map((v) => ({ value: v, y: y(v) }));
  return { width, height, points, band, yTicks };
}
