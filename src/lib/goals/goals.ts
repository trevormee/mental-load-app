/**
 * Goals: period math and progress evaluation. Pure and tested.
 *
 * Model (decided Nov 2026): each check-in records a *reading* (e.g. weight, savings balance)
 * for a period. Progress is the change between readings:
 * - decrease: a period is met if the reading dropped by ≥ target × periods elapsed
 * - increase: met if it rose by ≥ target × periods elapsed
 * - maintain: met if the reading is within ± target of the baseline
 * If there is no baseline, the first reading becomes the starting point (not evaluated).
 */
import { addDays, isoToUTCDate, formatISODate, toISODate, type ISODate } from "@/lib/dates/isoDate";

export const GOAL_PERIODS = ["weekly", "monthly", "quarterly", "yearly"] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];
export const GOAL_DIRECTIONS = ["decrease", "increase", "maintain"] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];

export interface Goal {
  targetValue: number;
  unit: string;
  direction: GoalDirection;
  period: GoalPeriod;
  baselineValue: number | null;
}

export interface Checkin {
  periodStart: ISODate;
  value: number;
  note?: string | null;
}

// ── Periods ─────────────────────────────────────────────────────────────────

/** First day of the period containing `date`. Weeks start on Sunday (matches the calendar). */
export function periodStart(date: ISODate, period: GoalPeriod): ISODate {
  const d = isoToUTCDate(date);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (period) {
    case "weekly":
      return addDays(date, -d.getUTCDay());
    case "monthly":
      return toISODate(new Date(Date.UTC(y, m, 1)));
    case "quarterly":
      return toISODate(new Date(Date.UTC(y, m - (m % 3), 1)));
    case "yearly":
      return toISODate(new Date(Date.UTC(y, 0, 1)));
  }
}

/** Start of the period after the one starting at `start`. */
export function nextPeriodStart(start: ISODate, period: GoalPeriod): ISODate {
  const d = isoToUTCDate(start);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (period) {
    case "weekly":
      return addDays(start, 7);
    case "monthly":
      return toISODate(new Date(Date.UTC(y, m + 1, 1)));
    case "quarterly":
      return toISODate(new Date(Date.UTC(y, m + 3, 1)));
    case "yearly":
      return toISODate(new Date(Date.UTC(y + 1, 0, 1)));
  }
}

/** Whole periods from `a` to `b` (both period starts). */
export function periodsBetween(a: ISODate, b: ISODate, period: GoalPeriod): number {
  const da = isoToUTCDate(a);
  const db = isoToUTCDate(b);
  const months = (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth());
  switch (period) {
    case "weekly":
      return Math.round((db.getTime() - da.getTime()) / (7 * 86_400_000));
    case "monthly":
      return months;
    case "quarterly":
      return Math.round(months / 3);
    case "yearly":
      return db.getUTCFullYear() - da.getUTCFullYear();
  }
}

/** The `n` most recent period starts ending with the one containing `today`, newest first. */
export function recentPeriods(today: ISODate, period: GoalPeriod, n: number): ISODate[] {
  const out: ISODate[] = [periodStart(today, period)];
  while (out.length < n) {
    const prev = periodStart(addDays(out[out.length - 1]!, -1), period);
    out.push(prev);
  }
  return out;
}

export function periodLabel(start: ISODate, period: GoalPeriod): string {
  switch (period) {
    case "weekly":
      return `Week of ${formatISODate(start, "MMM d, yyyy")}`;
    case "monthly":
      return formatISODate(start, "MMM yyyy");
    case "quarterly":
      return `Q${Math.floor(isoToUTCDate(start).getUTCMonth() / 3) + 1} ${start.slice(0, 4)}`;
    case "yearly":
      return start.slice(0, 4);
  }
}

const PERIOD_NOUN: Record<GoalPeriod, string> = { weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year" };

function fmt(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Formats a value with its unit: "$500", "4 lbs", "12.5 km". */
export function withUnit(value: number, unit: string): string {
  const v = fmt(Math.abs(value));
  const sign = value < 0 ? "−" : "";
  return unit === "$" ? `${sign}$${v}` : `${sign}${v} ${unit}`.trim();
}

/** "Lose 4 lbs per month" style summary. */
export function describeGoal(g: Goal): string {
  const per = PERIOD_NOUN[g.period];
  const amount = withUnit(g.targetValue, g.unit);
  switch (g.direction) {
    case "decrease":
      return `Down ${amount} per ${per}`;
    case "increase":
      return `Up ${amount} per ${per}`;
    case "maintain":
      return `Stay within ±${amount}${g.baselineValue !== null ? ` of ${withUnit(g.baselineValue, g.unit)}` : ""}, checked each ${per}`;
  }
}

// ── Evaluation ──────────────────────────────────────────────────────────────

export interface EvaluatedCheckin extends Checkin {
  /** Change since the previous reading (or baseline); null for the starting reading. */
  change: number | null;
  /** Periods since that previous reading (target scales with it). */
  periods: number;
  /** null = not evaluated (starting point). */
  met: boolean | null;
  /** How far short of the target (> 0 when not met), in the goal's unit. */
  shortBy: number;
}

export interface GoalSummary {
  rows: EvaluatedCheckin[];
  /** Baseline, or the first reading when there is no baseline. */
  start: number | null;
  latest: number | null;
  /** latest − start. */
  totalChange: number | null;
  periodsMet: number;
  periodsEvaluated: number;
}

const EPS = 1e-9;

export function evaluateGoal(goal: Goal, checkins: readonly Checkin[]): GoalSummary {
  const sorted = [...checkins].sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const rows: EvaluatedCheckin[] = [];
  let prev: { value: number; periodStart: ISODate | null } | null =
    goal.baselineValue !== null ? { value: goal.baselineValue, periodStart: null } : null;

  for (const c of sorted) {
    if (prev === null) {
      rows.push({ ...c, change: null, periods: 0, met: null, shortBy: 0 });
      prev = { value: c.value, periodStart: c.periodStart };
      continue;
    }
    const change = c.value - prev.value;
    // From the baseline, the first check-in counts as one period.
    const periods = prev.periodStart === null ? 1 : Math.max(1, periodsBetween(prev.periodStart, c.periodStart, goal.period));
    let met: boolean;
    let shortBy: number;
    if (goal.direction === "maintain") {
      const ref = goal.baselineValue ?? sorted[0]!.value;
      const off = Math.abs(c.value - ref);
      met = off <= goal.targetValue + EPS;
      shortBy = met ? 0 : off - goal.targetValue;
    } else {
      const wanted = goal.targetValue * periods;
      const achieved = goal.direction === "decrease" ? -change : change;
      met = achieved >= wanted - EPS;
      shortBy = met ? 0 : wanted - achieved;
    }
    rows.push({ ...c, change, periods, met, shortBy });
    prev = { value: c.value, periodStart: c.periodStart };
  }

  const start = goal.baselineValue ?? sorted[0]?.value ?? null;
  const latest = sorted.at(-1)?.value ?? null;
  const evaluated = rows.filter((r) => r.met !== null);
  return {
    rows,
    start,
    latest,
    totalChange: start !== null && latest !== null ? latest - start : null,
    periodsMet: evaluated.filter((r) => r.met).length,
    periodsEvaluated: evaluated.length,
  };
}

/** Is a check-in missing for the period containing `today`? */
export function checkinDue(goal: Pick<Goal, "period">, checkins: readonly Checkin[], today: ISODate): boolean {
  const current = periodStart(today, goal.period);
  return !checkins.some((c) => c.periodStart === current);
}
