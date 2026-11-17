/**
 * Review periods (SPEC F11). Pure and tested.
 * Calendar-aligned: today, week (Sun–Sat), month, quarter, year — navigable with prev/next.
 * Rolling: next 30/60/90 days, always from today.
 */
import { addDays, diffDays, formatISODate, isoToUTCDate, type ISODate } from "@/lib/dates/isoDate";
import { nextPeriodStart, periodStart } from "@/lib/goals/goals";

export const REVIEW_PERIODS = ["today", "week", "month", "quarter", "year", "next30", "next60", "next90"] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];

export const PERIOD_LABELS: Record<ReviewPeriod, string> = {
  today: "Today",
  week: "Week",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
  next30: "Next 30 days",
  next60: "Next 60 days",
  next90: "Next 90 days",
};

export interface DateRange {
  start: ISODate;
  end: ISODate; // inclusive
}

export interface ReviewRange extends DateRange {
  period: ReviewPeriod;
  /** Human title, e.g. "Week of Nov 15 – 21, 2026". */
  title: string;
  /** The equivalent period just before (for "Looking back"). */
  lookback: DateRange;
  /** Anchors for ← / →; null for rolling periods. */
  prev: ISODate | null;
  next: ISODate | null;
  /** Does the range include today? */
  current: boolean;
  /** Long periods collapse repeating items and group by week. */
  long: boolean;
}

const ROLLING: Partial<Record<ReviewPeriod, number>> = { next30: 30, next60: 60, next90: 90 };

function span(start: ISODate, end: ISODate): string {
  const sy = start.slice(0, 4), ey = end.slice(0, 4);
  const sm = start.slice(5, 7), em = end.slice(5, 7);
  if (sy !== ey) return `${formatISODate(start, "MMM d, yyyy")} – ${formatISODate(end, "MMM d, yyyy")}`;
  if (sm !== em) return `${formatISODate(start, "MMM d")} – ${formatISODate(end, "MMM d, yyyy")}`;
  return `${formatISODate(start, "MMM d")} – ${formatISODate(end, "d, yyyy")}`;
}

/** Start/end of the calendar-aligned period containing `anchor`. */
function alignedBounds(period: ReviewPeriod, anchor: ISODate): DateRange {
  if (period === "today" || ROLLING[period]) return { start: anchor, end: anchor };
  const gp = period === "week" ? "weekly" : period === "month" ? "monthly" : period === "quarter" ? "quarterly" : "yearly";
  const start = periodStart(anchor, gp);
  return { start, end: addDays(nextPeriodStart(start, gp), -1) };
}

/** The range for `period`, anchored on any date inside it (`anchor`; defaults to today). */
export function reviewRange(period: ReviewPeriod, today: ISODate, anchor: ISODate = today): ReviewRange {
  const rolling = ROLLING[period];
  if (rolling) {
    const end = addDays(today, rolling - 1);
    return {
      period,
      start: today,
      end,
      title: `${PERIOD_LABELS[period]} · ${span(today, end)}`,
      lookback: { start: addDays(today, -rolling), end: addDays(today, -1) },
      prev: null,
      next: null,
      current: true,
      long: rolling > 14,
    };
  }

  const { start, end } = alignedBounds(period, anchor);
  let title: string;
  if (period === "today") {
    title = formatISODate(anchor, "EEEE, MMM d, yyyy");
  } else {
    title =
      period === "week"
        ? `Week of ${span(start, end)}`
        : period === "month"
          ? formatISODate(start, "MMMM yyyy")
          : period === "quarter"
            ? `Q${Math.floor(isoToUTCDate(start).getUTCMonth() / 3) + 1} ${start.slice(0, 4)} · ${formatISODate(start, "MMM")}–${formatISODate(end, "MMM")}`
            : start.slice(0, 4);
  }
  const days = diffDays(start, end) + 1;
  const prev = addDays(start, -1);
  return {
    period,
    start,
    end,
    title,
    lookback: alignedBounds(period, prev),
    prev,
    next: addDays(end, 1),
    current: start <= today && today <= end,
    long: days > 14,
  };
}

/** The period that fits today's ritual: Jan 1 → year, quarter start → quarter, 1st → month, Sunday → week, else today. */
export function defaultPeriod(today: ISODate): ReviewPeriod {
  const d = isoToUTCDate(today);
  const day = d.getUTCDate();
  const month = d.getUTCMonth();
  if (day === 1 && month === 0) return "year";
  if (day === 1 && month % 3 === 0) return "quarter";
  if (day === 1) return "month";
  if (d.getUTCDay() === 0) return "week";
  return "today";
}

/** Sunday-start weeks overlapping a range (for grouping and heavy-week detection). */
export function weeksIn(range: DateRange): DateRange[] {
  const out: DateRange[] = [];
  for (let s = periodStart(range.start, "weekly"); s <= range.end; s = addDays(s, 7)) out.push({ start: s, end: addDays(s, 6) });
  return out;
}

