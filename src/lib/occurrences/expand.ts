/**
 * Occurrence engine: turns item definitions (+ overrides, prep steps) into dated occurrences
 * for a date range. Pure and deterministic — nothing here is stored (CLAUDE.md rule 7).
 *
 * Recurrence strategy: RRULEs are expanded with the `rrule` library on *floating* dates
 * (UTC midnight standing in for a calendar date, no TZID). Only after we have calendar dates
 * do we attach wall-clock times and resolve instants in the household timezone. This keeps
 * repeats on the right calendar day across DST changes and regardless of server timezone.
 */
import { RRule } from "rrule";
import {
  addDays,
  diffDays,
  isoToUTCDate,
  normalizeTime,
  toISODate,
  zonedInstant,
  type ISODate,
  type WallTime,
} from "@/lib/dates/isoDate";
import type {
  DateRange,
  ExpandableItem,
  Occurrence,
  OccurrenceOverride,
  PrepOccurrence,
  PrepStep,
} from "./types";

const DAY_MIN = 1440;

/** Builds the RRule for an item, anchored at its start date. Throws on an invalid rule. */
export function buildRule(rrule: string, startDate: ISODate, rruleUntil: ISODate | null): RRule {
  // Accept "RRULE:..." and drop any DTSTART/TZID — the item's start_date is the anchor.
  const body = rrule
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^DTSTART/i.test(l))
    .map((l) => l.replace(/^RRULE:/i, ""))
    .join(";");
  const opts = RRule.parseString(body);
  if (opts.freq === undefined) throw new Error(`RRULE missing FREQ: ${rrule}`);
  delete opts.tzid;
  delete opts.dtstart;

  let until = opts.until ?? null;
  if (rruleUntil) {
    const u = isoToUTCDate(rruleUntil);
    if (!until || u < until) until = u;
  }
  return new RRule({ ...opts, dtstart: isoToUTCDate(startDate), until });
}

/** True if `rrule` parses into a usable rule. For editor validation. */
export function isValidRrule(rrule: string): boolean {
  try {
    buildRule(rrule, "2000-01-01", null);
    return true;
  } catch {
    return false;
  }
}

function hasOccurrences(item: ExpandableItem): item is ExpandableItem & { startDate: ISODate } {
  return (
    item.status === "active" &&
    item.startDate !== null &&
    item.type !== "goal" &&
    item.type !== "backlog"
  );
}

function spanDays(item: ExpandableItem & { startDate: ISODate }): number {
  return item.endDate ? Math.max(0, diffDays(item.startDate, item.endDate)) : 0;
}

/** Original (un-overridden) occurrence dates whose first day falls in [start, end]. */
function originalDates(item: ExpandableItem & { startDate: ISODate }, start: ISODate, end: ISODate): ISODate[] {
  if (!item.rrule) {
    return item.startDate >= start && item.startDate <= end ? [item.startDate] : [];
  }
  const rule = buildRule(item.rrule, item.startDate, item.rruleUntil);
  // Floating dates sit at 00:00Z; extend the upper bound to the end of `end` in case a rule
  // carries BYHOUR etc. Dedupe because such rules can yield several instants per day.
  const after = isoToUTCDate(start);
  const before = new Date(isoToUTCDate(end).getTime() + 86_399_999);
  return [...new Set(rule.between(after, before, true).map(toISODate))];
}

function isOriginalDate(item: ExpandableItem & { startDate: ISODate }, d: ISODate): boolean {
  return originalDates(item, d, d).length > 0;
}

/**
 * True if `date` is an original (un-overridden) occurrence date of `item`. Used to validate
 * skip/move requests so overrides only ever target real occurrences. Archived items count,
 * since their schedule still exists.
 */
export function isOccurrenceOf(item: ExpandableItem, date: ISODate): boolean {
  if (item.startDate === null || item.type === "goal" || item.type === "backlog") return false;
  return isOriginalDate({ ...item, startDate: item.startDate }, date);
}

function toMinutes(t: WallTime): number {
  const [h, m] = normalizeTime(t).split(":").map(Number) as [number, number];
  return h * 60 + m;
}

function fromMinutes(min: number): WallTime {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Wall-clock duration of a timed occurrence, in minutes, from its first day's start time to
 * its last day's end time. A single-day item whose end time is not after its start is
 * treated as ending the next day (e.g. 22:00–01:00).
 */
function wallDurationMinutes(item: ExpandableItem, span: number): number | null {
  if (!item.startTime || !item.endTime) return null;
  let d = span * DAY_MIN + toMinutes(item.endTime) - toMinutes(item.startTime);
  if (d <= 0) d += DAY_MIN;
  return d;
}

function intersects(aStart: ISODate, aEnd: ISODate, r: DateRange): boolean {
  return aStart <= r.end && aEnd >= r.start;
}

/**
 * Occurrences of one item that overlap `range` (inclusive), with overrides applied.
 * Multi-day occurrences are included if any of their days overlap the range.
 */
export function expandItem(
  item: ExpandableItem,
  overrides: readonly OccurrenceOverride[],
  range: DateRange,
  tz: string,
): Occurrence[] {
  if (!hasOccurrences(item)) return [];
  const span = spanDays(item);
  const duration = wallDurationMinutes(item, span);

  const byDate = new Map<ISODate, OccurrenceOverride>();
  for (const o of overrides) if (o.itemId === item.id) byDate.set(o.occurrenceDate, o);

  const candidates = new Set(originalDates(item, addDays(range.start, -span), range.end));
  // Occurrences moved *into* the range from elsewhere.
  for (const o of byDate.values()) {
    if (
      o.action === "move" &&
      o.newDate &&
      intersects(o.newDate, addDays(o.newDate, span), range) &&
      isOriginalDate(item, o.occurrenceDate)
    ) {
      candidates.add(o.occurrenceDate);
    }
  }

  const out: Occurrence[] = [];
  for (const occurrenceDate of candidates) {
    const o = byDate.get(occurrenceDate);
    if (o?.action === "skip") continue;
    const move = o?.action === "move" ? o : null;

    const date = move?.newDate ?? occurrenceDate;
    const endDate = addDays(date, span);
    if (!intersects(date, endDate, range)) continue;

    const startTime = move?.newTime ? normalizeTime(move.newTime) : item.startTime ? normalizeTime(item.startTime) : null;
    let endTime: WallTime | null = null;
    let start: Date | null = null;
    let end: Date | null = null;
    if (startTime) {
      start = zonedInstant(date, startTime, tz);
      if (duration !== null) {
        const endTotal = toMinutes(startTime) + duration;
        const endDay = addDays(date, Math.floor(endTotal / DAY_MIN));
        endTime = fromMinutes(endTotal % DAY_MIN);
        end = zonedInstant(endDay, endTime, tz);
      }
    }

    out.push({
      itemId: item.id,
      occurrenceDate,
      date,
      endDate,
      allDay: startTime === null,
      startTime,
      endTime,
      start,
      end,
      moved: move !== null && (date !== occurrenceDate || startTime !== (item.startTime && normalizeTime(item.startTime))),
    });
  }
  return out.sort(compareOccurrences);
}

/** Prep-step occurrences that fall in `range`: each is its parent's effective date minus offset. */
export function expandPrepSteps(
  item: ExpandableItem,
  prepSteps: readonly PrepStep[],
  overrides: readonly OccurrenceOverride[],
  range: DateRange,
  tz: string,
): PrepOccurrence[] {
  const steps = prepSteps.filter((s) => s.itemId === item.id);
  if (steps.length === 0) return [];
  for (const s of steps) {
    if (!Number.isInteger(s.offsetDays) || s.offsetDays <= 0) {
      throw new Error(`Prep step ${s.id} has invalid offsetDays ${s.offsetDays}`);
    }
  }
  const minOff = Math.min(...steps.map((s) => s.offsetDays));
  const maxOff = Math.max(...steps.map((s) => s.offsetDays));
  // Parents whose start date lies in [range.start + minOff, range.end + maxOff] can produce prep in range.
  const parents = expandItem(
    item,
    overrides,
    { start: addDays(range.start, minOff), end: addDays(range.end, maxOff) },
    tz,
  );

  const out: PrepOccurrence[] = [];
  for (const p of parents) {
    for (const s of steps) {
      const date = addDays(p.date, -s.offsetDays);
      if (date < range.start || date > range.end) continue;
      out.push({
        itemId: item.id,
        prepStepId: s.id,
        title: s.title,
        offsetDays: s.offsetDays,
        occurrenceDate: p.occurrenceDate,
        parentDate: p.date,
        date,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.offsetDays - a.offsetDays || a.itemId.localeCompare(b.itemId));
}

export interface ExpandedRange {
  occurrences: Occurrence[];
  prep: PrepOccurrence[];
}

/** Expands many items at once. Invalid RRULEs are reported, not thrown, so one bad row can't blank the calendar. */
export function expandAll(
  items: readonly ExpandableItem[],
  overrides: readonly OccurrenceOverride[],
  prepSteps: readonly PrepStep[],
  range: DateRange,
  tz: string,
  onError: (itemId: string, err: unknown) => void = () => {},
): ExpandedRange {
  const occurrences: Occurrence[] = [];
  const prep: PrepOccurrence[] = [];
  for (const item of items) {
    try {
      occurrences.push(...expandItem(item, overrides, range, tz));
      prep.push(...expandPrepSteps(item, prepSteps, overrides, range, tz));
    } catch (err) {
      onError(item.id, err);
    }
  }
  occurrences.sort(compareOccurrences);
  prep.sort((a, b) => a.date.localeCompare(b.date) || b.offsetDays - a.offsetDays);
  return { occurrences, prep };
}

/** By date; all-day before timed; then by start time; then item id for stability. */
export function compareOccurrences(a: Occurrence, b: Occurrence): number {
  return (
    a.date.localeCompare(b.date) ||
    Number(!a.allDay) - Number(!b.allDay) ||
    (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
    a.itemId.localeCompare(b.itemId)
  );
}
