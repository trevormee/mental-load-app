/**
 * Done log: groups completions by household-local month and day. Pure and tested.
 */
import { formatInTimeZone } from "date-fns-tz";
import { zonedInstant, type ISODate } from "@/lib/dates/isoDate";

/** Key identifying one completable thing (main occurrence, prep step, or backlog item). */
export function completionKey(itemId: string, prepStepId: string | null, occurrenceDate: ISODate | null): string {
  return `${itemId}|${prepStepId ?? ""}|${occurrenceDate ?? ""}`;
}

export interface DoneRow {
  id: string;
  itemId: string;
  prepStepId: string | null;
  occurrenceDate: ISODate | null;
  completedBy: string;
  /** ISO timestamp (timestamptz). */
  completedAt: string;
  note: string | null;
  itemTitle: string;
  hatId: string;
  prepTitle: string | null;
}

export interface DoneFilters {
  /** "YYYY-MM" in the household timezone. */
  month: string;
  hatId: string | null;
  personId: string | null;
}

/** Household-local "YYYY-MM" of an instant. */
export function monthOf(ts: string, tz: string): string {
  return formatInTimeZone(new Date(ts), tz, "yyyy-MM");
}

/** Household-local "YYYY-MM-DD" of an instant. */
export function dayOf(ts: string, tz: string): ISODate {
  return formatInTimeZone(new Date(ts), tz, "yyyy-MM-dd");
}

/** The `n` months ending at `month` (inclusive), newest first. */
export function recentMonths(month: string, n: number): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** UTC instants bounding a household-local month: [start, end). */
export function monthBounds(month: string, tz: string): { start: string; end: string } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  // Local midnight on the 1st (DST-aware: Nov 1 midnight is still CDT).
  const startOf = (ym: string) => zonedInstant(`${ym}-01`, "00:00", tz).toISOString();
  return { start: startOf(month), end: startOf(next) };
}

export interface DoneDay {
  day: ISODate;
  rows: DoneRow[];
}

export interface DoneLog {
  /** Counts per month for the `months` list, after hat/person filters. */
  counts: { month: string; count: number }[];
  /** Selected month's rows grouped by local day, newest first. */
  days: DoneDay[];
  total: number;
}

export function buildDoneLog(rows: readonly DoneRow[], filters: DoneFilters, months: readonly string[], tz: string): DoneLog {
  const matching = rows.filter(
    (r) => (!filters.hatId || r.hatId === filters.hatId) && (!filters.personId || r.completedBy === filters.personId),
  );
  const countBy = new Map<string, number>();
  for (const r of matching) {
    const m = monthOf(r.completedAt, tz);
    countBy.set(m, (countBy.get(m) ?? 0) + 1);
  }

  const inMonth = matching
    .filter((r) => monthOf(r.completedAt, tz) === filters.month)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id));
  const days: DoneDay[] = [];
  for (const r of inMonth) {
    const d = dayOf(r.completedAt, tz);
    const last = days[days.length - 1];
    if (last?.day === d) last.rows.push(r);
    else days.push({ day: d, rows: [r] });
  }
  return { counts: months.map((m) => ({ month: m, count: countBy.get(m) ?? 0 })), days, total: inMonth.length };
}
