/**
 * Recurrence presets for the editor ⇄ RFC 5545 RRULE strings.
 *
 * This only *builds and reads* rule strings; expanding them into dates is always done by the
 * `rrule` library (see src/lib/occurrences). Anything that doesn't match a preset exactly
 * round-trips as `custom` so no rule is ever silently changed.
 */
import { RRule } from "rrule";
import { isoToUTCDate, formatISODate, type ISODate } from "@/lib/dates/isoDate";

export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type Nth = 1 | 2 | 3 | 4 | -1;

export type Recurrence =
  | { kind: "daily"; interval: number }
  | { kind: "weekly"; interval: number; days: Weekday[] }
  /** day 1–31, or -1 for the last day of the month */
  | { kind: "monthlyDay"; interval: number; day: number }
  | { kind: "monthlyWeekday"; interval: number; nth: Nth; weekday: Weekday }
  | { kind: "yearly"; interval: number }
  /** e.g. Thanksgiving: the 4th Thursday of November. `month` is 1–12. */
  | { kind: "yearlyWeekday"; interval: number; month: number; nth: Nth; weekday: Weekday }
  | { kind: "custom"; rrule: string };

export type RecurrenceKind = Recurrence["kind"];

const WEEKDAY_NAMES: Record<Weekday, string> = {
  MO: "Monday", TU: "Tuesday", WE: "Wednesday", TH: "Thursday", FR: "Friday", SA: "Saturday", SU: "Sunday",
};
const WEEKDAY_SHORT: Record<Weekday, string> = {
  MO: "Mon", TU: "Tue", WE: "Wed", TH: "Thu", FR: "Fri", SA: "Sat", SU: "Sun",
};

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export function weekdayName(d: Weekday, short = false): string {
  return short ? WEEKDAY_SHORT[d] : WEEKDAY_NAMES[d];
}

/** Weekday of a calendar date. */
export function weekdayOf(date: ISODate): Weekday {
  // getUTCDay: 0 = Sunday … 6 = Saturday
  const idx = (isoToUTCDate(date).getUTCDay() + 6) % 7;
  return WEEKDAYS[idx]!;
}

/** Which occurrence of its weekday a date is in its month: 1–4, or -1 if it's the last (5th). */
export function nthOfMonth(date: ISODate): Nth {
  const day = isoToUTCDate(date).getUTCDate();
  const n = Math.ceil(day / 7);
  return n >= 5 ? -1 : (n as Nth);
}

/** A sensible preset of `kind` for an item starting on `startDate`. */
export function defaultRecurrence(kind: RecurrenceKind, startDate: ISODate): Recurrence {
  const day = isoToUTCDate(startDate).getUTCDate();
  switch (kind) {
    case "daily":
      return { kind, interval: 1 };
    case "weekly":
      return { kind, interval: 1, days: [weekdayOf(startDate)] };
    case "monthlyDay":
      return { kind, interval: 1, day };
    case "monthlyWeekday":
      return { kind, interval: 1, nth: nthOfMonth(startDate), weekday: weekdayOf(startDate) };
    case "yearly":
      return { kind, interval: 1 };
    case "yearlyWeekday":
      return { kind, interval: 1, month: isoToUTCDate(startDate).getUTCMonth() + 1, nth: nthOfMonth(startDate), weekday: weekdayOf(startDate) };
    case "custom":
      return { kind, rrule: "FREQ=MONTHLY" };
  }
}

const interval = (n: number) => (n > 1 ? `;INTERVAL=${n}` : "");
const sortDays = (days: Weekday[]) => [...new Set(days)].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));

export function toRrule(r: Recurrence): string {
  switch (r.kind) {
    case "daily":
      return `FREQ=DAILY${interval(r.interval)}`;
    case "weekly":
      return `FREQ=WEEKLY${interval(r.interval)};BYDAY=${sortDays(r.days).join(",")}`;
    case "monthlyDay":
      return `FREQ=MONTHLY${interval(r.interval)};BYMONTHDAY=${r.day}`;
    case "monthlyWeekday":
      return `FREQ=MONTHLY${interval(r.interval)};BYDAY=${r.nth}${r.weekday}`;
    case "yearly":
      return `FREQ=YEARLY${interval(r.interval)}`;
    case "yearlyWeekday":
      return `FREQ=YEARLY${interval(r.interval)};BYMONTH=${r.month};BYDAY=${r.nth}${r.weekday}`;
    case "custom":
      return r.rrule.trim().replace(/^RRULE:/i, "");
  }
}

/** Reads a stored rule back into a preset; anything unusual becomes `custom`. */
export function fromRrule(rrule: string): Recurrence {
  const custom: Recurrence = { kind: "custom", rrule: rrule.trim().replace(/^RRULE:/i, "") };
  let o: ReturnType<typeof RRule.parseString>;
  try {
    o = RRule.parseString(custom.rrule);
  } catch {
    return custom;
  }
  const keys = Object.keys(o).filter((k) => (o as Record<string, unknown>)[k] !== undefined);
  const only = (...allowed: string[]) => keys.every((k) => allowed.includes(k));
  const iv = o.interval ?? 1;
  const days = (Array.isArray(o.byweekday) ? o.byweekday : o.byweekday != null ? [o.byweekday] : []) as unknown[];
  const asWeekday = (d: unknown): { weekday: number; n?: number } | null =>
    typeof d === "object" && d !== null && "weekday" in d ? (d as { weekday: number; n?: number }) : null;

  let result: Recurrence | null = null;
  if (o.freq === RRule.DAILY && only("freq", "interval")) {
    result = { kind: "daily", interval: iv };
  } else if (o.freq === RRule.WEEKLY && only("freq", "interval", "byweekday") && days.length > 0) {
    const parsed = days.map(asWeekday);
    if (parsed.every((d) => d && d.n === undefined)) {
      result = { kind: "weekly", interval: iv, days: parsed.map((d) => WEEKDAYS[d!.weekday]!) };
    }
  } else if (o.freq === RRule.MONTHLY && only("freq", "interval", "bymonthday")) {
    const md = Array.isArray(o.bymonthday) ? o.bymonthday : [o.bymonthday];
    if (md.length === 1 && typeof md[0] === "number" && (md[0] === -1 || (md[0] >= 1 && md[0] <= 31))) {
      result = { kind: "monthlyDay", interval: iv, day: md[0] };
    }
  } else if (o.freq === RRule.MONTHLY && only("freq", "interval", "byweekday") && days.length === 1) {
    const d = asWeekday(days[0]);
    if (d && d.n !== undefined && [1, 2, 3, 4, -1].includes(d.n)) {
      result = { kind: "monthlyWeekday", interval: iv, nth: d.n as Nth, weekday: WEEKDAYS[d.weekday]! };
    }
  } else if (o.freq === RRule.YEARLY && only("freq", "interval")) {
    result = { kind: "yearly", interval: iv };
  } else if (o.freq === RRule.YEARLY && only("freq", "interval", "bymonth", "byweekday") && days.length === 1) {
    const months = Array.isArray(o.bymonth) ? o.bymonth : [o.bymonth];
    const d = asWeekday(days[0]);
    const m = months[0];
    if (months.length === 1 && typeof m === "number" && m >= 1 && m <= 12 && d && d.n !== undefined && [1, 2, 3, 4, -1].includes(d.n)) {
      result = { kind: "yearlyWeekday", interval: iv, month: m, nth: d.n as Nth, weekday: WEEKDAYS[d.weekday]! };
    }
  }
  // Only accept the preset if it rebuilds the same rule (guards against parser quirks).
  return result && sameRule(toRrule(result), custom.rrule) ? result : custom;
}

function sameRule(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toUpperCase()
      .split(";")
      .filter((p) => p && p !== "INTERVAL=1")
      .map((p) => p.replace(/=\+/, "="))
      .sort()
      .join(";");
  return norm(a) === norm(b);
}

function ordinal(n: number): string {
  if (n === -1) return "last";
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

function every(n: number, unit: string, adverb: string): string {
  return n > 1 ? `Every ${n} ${unit}s` : adverb;
}

/** Human-readable description, e.g. "Every 3 months on the 15th". */
export function describeRecurrence(r: Recurrence, startDate?: ISODate | null): string {
  switch (r.kind) {
    case "daily":
      return every(r.interval, "day", "Daily");
    case "weekly": {
      const days = sortDays(r.days);
      const list = days.length === 7 ? "every day" : days.map((d) => weekdayName(d, days.length > 2)).join(", ");
      return `${every(r.interval, "week", "Weekly")} on ${list}`;
    }
    case "monthlyDay":
      return `${every(r.interval, "month", "Monthly")} on the ${r.day === -1 ? "last day" : ordinal(r.day)}`;
    case "monthlyWeekday":
      return `${every(r.interval, "month", "Monthly")} on the ${ordinal(r.nth)} ${weekdayName(r.weekday)}`;
    case "yearly":
      return startDate
        ? `${every(r.interval, "year", "Yearly")} on ${formatISODate(startDate, "MMM d")}`
        : every(r.interval, "year", "Yearly");
    case "yearlyWeekday":
      return `${every(r.interval, "year", "Yearly")} on the ${ordinal(r.nth)} ${weekdayName(r.weekday)} of ${MONTH_NAMES[r.month - 1]}`;
    case "custom": {
      try {
        const text = RRule.fromString(toRrule(r)).toText();
        return text.charAt(0).toUpperCase() + text.slice(1);
      } catch {
        return "Custom repeat";
      }
    }
  }
}

export function describeRrule(rrule: string, startDate?: ISODate | null): string {
  return describeRecurrence(fromRrule(rrule), startDate);
}
