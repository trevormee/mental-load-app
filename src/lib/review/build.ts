/**
 * Review builder (SPEC F11 / §6): turns calendar entries into review sections. Pure and tested.
 * Input entries come from the same loader as the calendar, so skips, moves, prep steps,
 * visibility and done state are already applied.
 *
 * Checklist entries (same-day prep steps) are nested under their occurrence's row (`checklist`)
 * instead of appearing as rows of their own.
 */
import type { CalendarEntry } from "@/lib/calendar/entries";
import { addDays, formatISODate, type ISODate } from "@/lib/dates/isoDate";
import type { ItemType } from "@/lib/occurrences";
import { weeksIn, type DateRange, type ReviewRange } from "./periods";

export const OVERDUE_WINDOW_DAYS = 30;
export const HEAVY_WEEK_ITEMS = 8;
export const HEAVY_WEEK_DEADLINES = 3;

export interface ReviewRow {
  key: string;
  kind: "occurrence" | "prep" | "checklist";
  itemId: string;
  itemType: ItemType;
  /** Display title (deadlines: "Due: …", prep: "Prep: … (item)"). */
  title: string;
  itemTitle: string;
  hatId: string;
  /** Effective first day and last day (inclusive). */
  date: ISODate;
  endDate: ISODate;
  /** "HH:MM" or null for all-day. */
  time: string | null;
  occurrenceDate: ISODate;
  prepStepId: string | null;
  parentDate: ISODate | null;
  done: boolean;
  doneBy: string | null;
  /** Prep/checklist: counted done because the main occurrence is done. */
  doneWithParent: boolean;
  /** Occurrences: the day's checklist, in entered order. */
  checklist: ReviewRow[];
  /** Informational (e.g. a holiday): shown, but never "missed" and no check-off. */
  infoOnly: boolean;
  assignedTo: string | null;
  ownerId: string;
  moved: boolean;
  /** Needs attention only: earlier missed dates of the same repeating item, collapsed into this row. */
  alsoMissed: number;
}

export interface RowGroup {
  /** Group heading, e.g. "Tue, Nov 17" or "Week of Nov 15". */
  label: string;
  start: ISODate;
  rows: ReviewRow[];
}

export interface RecurringSummary {
  itemId: string;
  title: string;
  hatId: string;
  count: number;
  doneCount: number;
  /** Next not-done date on/after today within the range, if any. */
  nextDate: ISODate | null;
}

export interface HeavyWeek {
  start: ISODate;
  end: ISODate;
  count: number;
  reasons: string[];
}

export interface Review {
  /** Before today, not done (last 30 days); repeating items collapsed to their latest miss. Only when the period includes today. */
  needsAttention: ReviewRow[];
  /** Prep steps in the period (long periods: only for non-repeating items). */
  startNow: RowGroup[];
  /** Short periods: every main occurrence, by day. */
  byDay: RowGroup[];
  /** Long periods: deadlines / events by week; repeating items summarized. */
  deadlines: RowGroup[];
  events: RowGroup[];
  recurring: RecurringSummary[];
  heavyWeeks: HeavyWeek[];
  /** Main occurrences + prep steps in the period. */
  total: number;
  doneInPeriod: number;
}

export function toRow(e: CalendarEntry): ReviewRow {
  const date = e.start.slice(0, 10);
  const endDate = e.allDay ? (e.end ? addDays(e.end, -1) : date) : (e.end ?? e.start).slice(0, 10);
  return {
    key: e.id,
    kind: e.kind,
    itemId: e.itemId,
    itemType: e.itemType,
    title: e.title,
    itemTitle: e.itemTitle,
    hatId: e.hatId,
    date,
    endDate: endDate < date ? date : endDate,
    time: e.allDay ? null : e.start.slice(11, 16),
    occurrenceDate: e.occurrenceDate,
    prepStepId: e.prepStepId,
    parentDate: e.parentDate ?? null,
    done: e.done,
    doneBy: e.doneBy,
    doneWithParent: e.doneWithParent,
    checklist: [],
    infoOnly: e.infoOnly,
    assignedTo: e.assignedTo,
    ownerId: e.ownerId,
    moved: e.moved,
    alsoMissed: 0,
  };
}

/** Keep only the latest missed date of each repeating item (and of each of its prep steps). */
function collapseRepeating(rows: ReviewRow[]): ReviewRow[] {
  const latest = new Map<string, ReviewRow>();
  const out: ReviewRow[] = [];
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    if (r.itemType !== "recurring") {
      out.push(r);
      continue;
    }
    const k = `${r.itemId}|${r.prepStepId ?? ""}`;
    const keep = latest.get(k);
    if (keep) keep.alsoMissed += 1;
    else {
      const copy = { ...r, alsoMissed: 0 };
      latest.set(k, copy);
      out.push(copy);
    }
  }
  return out;
}

const byDateTime = (a: ReviewRow, b: ReviewRow) =>
  a.date.localeCompare(b.date) ||
  Number(a.time !== null) - Number(b.time !== null) ||
  (a.time ?? "").localeCompare(b.time ?? "") ||
  Number(a.kind === "occurrence") - Number(b.kind === "occurrence") ||
  a.title.localeCompare(b.title);

const overlaps = (r: ReviewRow, range: DateRange) => r.date <= range.end && r.endDate >= range.start;
const clipStart = (r: ReviewRow, range: DateRange) => (r.date < range.start ? range.start : r.date);

function groupBy(rows: ReviewRow[], range: DateRange, unit: "day" | "week"): RowGroup[] {
  const groups = new Map<ISODate, RowGroup>();
  if (unit === "day") {
    for (const r of rows) {
      const d = clipStart(r, range);
      if (!groups.has(d)) groups.set(d, { label: formatISODate(d, "EEEE, MMM d"), start: d, rows: [] });
      groups.get(d)!.rows.push(r);
    }
  } else {
    const weeks = weeksIn(range);
    for (const r of rows) {
      const d = clipStart(r, range);
      const w = weeks.find((x) => x.start <= d && d <= x.end)!;
      if (!groups.has(w.start)) groups.set(w.start, { label: `Week of ${formatISODate(w.start, "MMM d")}`, start: w.start, rows: [] });
      groups.get(w.start)!.rows.push(r);
    }
  }
  return [...groups.values()].sort((a, b) => a.start.localeCompare(b.start)).map((g) => ({ ...g, rows: g.rows.sort(byDateTime) }));
}

/** Weeks that look overloaded, with plain-language reasons (SPEC §6.3). */
export function heavyWeeks(rows: readonly ReviewRow[], range: DateRange): HeavyWeek[] {
  const out: HeavyWeek[] = [];
  for (const w of weeksIn(range)) {
    // Informational dates (holidays) aren't work; their prep steps still count.
    const inWeek = rows.filter((r) => !r.infoOnly && overlaps(r, w));
    const reasons: string[] = [];
    if (inWeek.length >= HEAVY_WEEK_ITEMS) reasons.push(`${inWeek.length} things scheduled`);
    const deadlines = inWeek.filter((r) => r.kind === "occurrence" && r.itemType === "deadline");
    if (deadlines.length >= HEAVY_WEEK_DEADLINES) reasons.push(`${deadlines.length} deadlines`);
    for (const trip of inWeek.filter((r) => r.kind === "occurrence" && r.itemType === "event" && r.endDate > r.date)) {
      const during = inWeek.filter(
        (r) => r !== trip && r.kind === "occurrence" && (r.itemType === "event" || r.itemType === "deadline") && r.date <= trip.endDate && r.endDate >= trip.date,
      );
      if (during.length >= 2) reasons.push(`${trip.itemTitle} overlaps ${during.length} other events/deadlines`);
    }
    if (reasons.length) out.push({ start: w.start, end: w.end, count: inWeek.length, reasons });
  }
  return out;
}

/** Top-level rows, with each checklist row moved under its occurrence (orphans stay top-level). */
export function nestChecklists(all: readonly ReviewRow[]): ReviewRow[] {
  const rows = all.map((r) => ({ ...r, checklist: [] as ReviewRow[] }));
  const parents = new Map(rows.filter((r) => r.kind === "occurrence").map((r) => [`${r.itemId}|${r.occurrenceDate}`, r]));
  return rows.filter((r) => {
    if (r.kind !== "checklist") return true;
    const parent = parents.get(`${r.itemId}|${r.occurrenceDate}`);
    if (!parent) return true;
    parent.checklist.push(r);
    return false;
  });
}

/** Still something to do: the item itself (unless info only) or any of its checklist. */
export const hasOpenWork = (r: ReviewRow) => (!r.done && !r.infoOnly) || r.checklist.some((c) => !c.done);

export function buildReview(entries: readonly CalendarEntry[], range: ReviewRange, today: ISODate): Review {
  const rows = nestChecklists(entries.map(toRow));
  const inRange = rows.filter((r) => overlaps(r, range));
  // Overdue items only matter on views that include today (not past or future periods).
  const needsAttention = range.current
    ? collapseRepeating(rows.filter((r) => hasOpenWork(r) && r.endDate < today && r.date >= addDays(today, -OVERDUE_WINDOW_DAYS))).sort(byDateTime)
    : [];

  const main = inRange.filter((r) => r.kind === "occurrence");
  const prep = inRange.filter((r) => r.kind !== "occurrence");
  const total = inRange.length;
  const doneInPeriod = inRange.filter((r) => r.done).length;

  if (!range.long) {
    return {
      needsAttention,
      startNow: prep.length ? [{ label: "", start: range.start, rows: prep.sort(byDateTime) }] : [],
      byDay: groupBy(main, range, "day"),
      deadlines: [],
      events: [],
      recurring: [],
      heavyWeeks: [],
      total,
      doneInPeriod,
    };
  }

  // Long periods: repeating items (and their prep) are summarized instead of listed.
  const repeating = (r: ReviewRow) => r.itemType === "recurring";
  const recurringMap = new Map<string, RecurringSummary>();
  for (const r of main.filter(repeating).sort(byDateTime)) {
    const s = recurringMap.get(r.itemId) ?? { itemId: r.itemId, title: r.itemTitle, hatId: r.hatId, count: 0, doneCount: 0, nextDate: null };
    s.count += 1;
    if (r.done) s.doneCount += 1;
    if (!r.done && r.date >= today && !s.nextDate) s.nextDate = r.date;
    recurringMap.set(r.itemId, s);
  }

  return {
    needsAttention,
    startNow: groupBy(prep.filter((r) => !repeating(r)), range, "week"),
    byDay: [],
    deadlines: groupBy(main.filter((r) => r.itemType === "deadline"), range, "week"),
    events: groupBy(main.filter((r) => r.itemType === "event"), range, "week"),
    recurring: [...recurringMap.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title)),
    heavyWeeks: heavyWeeks(inRange, range),
    total,
    doneInPeriod,
  };
}
