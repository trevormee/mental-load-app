/**
 * Calendar-date helpers on plain `YYYY-MM-DD` strings.
 *
 * Calendar dates have no timezone, so all arithmetic here uses UTC-midnight `Date`s
 * internally. This makes results independent of the machine's local timezone and of DST.
 */
import { formatInTimeZone, fromZonedTime, getTimezoneOffset } from "date-fns-tz";

/** A calendar date, `YYYY-MM-DD`. */
export type ISODate = string;
/** A wall-clock time, `HH:MM` or `HH:MM:SS` (as Postgres `time` returns it). */
export type WallTime = string;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const DAY_MS = 86_400_000;

export function isISODate(s: string): boolean {
  const m = ISO_DATE_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return toISODate(d) === s;
}

export function isWallTime(s: string): boolean {
  return WALL_TIME_RE.test(s);
}

/** UTC-midnight Date for a calendar date. Throws on invalid input. */
export function isoToUTCDate(iso: ISODate): Date {
  if (!isISODate(iso)) throw new Error(`Invalid ISO date: ${iso}`);
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

/** Calendar date of a Date, read in UTC (pairs with `isoToUTCDate`). */
export function toISODate(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: ISODate, days: number): ISODate {
  return toISODate(new Date(isoToUTCDate(iso).getTime() + days * DAY_MS));
}

/** Whole days from `a` to `b` (b - a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((isoToUTCDate(b).getTime() - isoToUTCDate(a).getTime()) / DAY_MS);
}

/** ISO dates compare correctly as strings; these exist for readability. */
export const isBefore = (a: ISODate, b: ISODate) => a < b;
export const isAfter = (a: ISODate, b: ISODate) => a > b;
export const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);
export const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** Normalize `HH:MM:SS` → `HH:MM`. */
export function normalizeTime(t: WallTime): WallTime {
  if (!isWallTime(t)) throw new Error(`Invalid time: ${t}`);
  return t.slice(0, 5);
}

/**
 * The instant for a wall-clock date+time in `tz`.
 *
 * - Ambiguous times (fall-back, e.g. 01:30 on the 1st Sunday of November) resolve to one of
 *   the two instants (date-fns-tz's choice).
 * - Nonexistent times (spring-forward gap, e.g. 02:30 on the 2nd Sunday of March in Chicago)
 *   are pushed *forward* by the gap, so 02:30 → 03:30 CDT. This matches RFC 5545 and
 *   Temporal's "compatible" disambiguation; date-fns-tz alone would move it back to 01:30 CST.
 */
export function zonedInstant(date: ISODate, time: WallTime, tz: string): Date {
  const hm = normalizeTime(time);
  const instant = fromZonedTime(`${date}T${hm}:00`, tz);
  if (formatInTimeZone(instant, tz, "yyyy-MM-dd'T'HH:mm") === `${date}T${hm}`) return instant;

  // In a gap: interpret the wall time with the UTC offset in effect *before* the transition.
  const [h, m] = hm.split(":").map(Number) as [number, number];
  const naiveUTC = isoToUTCDate(date).getTime() + (h * 60 + m) * 60_000;
  const offsetBefore = getTimezoneOffset(tz, new Date(naiveUTC - 86_400_000));
  return new Date(naiveUTC - offsetBefore);
}

/**
 * Formats a calendar date with a date-fns pattern (e.g. "EEE, MMM d"). Formats in UTC so the
 * machine's timezone can never shift the day.
 */
export function formatISODate(iso: ISODate, pattern: string): string {
  return formatInTimeZone(isoToUTCDate(iso), "UTC", pattern);
}

/** "14:30" → "2:30 PM"; "09:00" → "9 AM". */
export function formatWallTime(t: WallTime): string {
  const [h, m] = normalizeTime(t).split(":").map(Number) as [number, number];
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Today's calendar date in `tz` at instant `now`. */
export function todayInTz(tz: string, now: Date = new Date()): ISODate {
  return formatInTimeZone(now, tz, "yyyy-MM-dd");
}
