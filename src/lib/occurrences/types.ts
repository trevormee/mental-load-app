import type { ISODate, WallTime } from "@/lib/dates/isoDate";

export type ItemType = "event" | "recurring" | "deadline" | "goal" | "backlog";

/** The subset of an `items` row the occurrence engine needs. */
export interface ExpandableItem {
  id: string;
  type: ItemType;
  status: "active" | "archived";
  startDate: ISODate | null;
  /** Last day of a multi-day event (inclusive). Null = single day. */
  endDate: ISODate | null;
  /** Null = all-day. */
  startTime: WallTime | null;
  endTime: WallTime | null;
  /** RFC 5545 RRULE body, e.g. `FREQ=MONTHLY;BYMONTHDAY=1`. DTSTART comes from `startDate`. */
  rrule: string | null;
  /** Inclusive last date the series may occur on. */
  rruleUntil: ISODate | null;
}

export interface OccurrenceOverride {
  itemId: string;
  /** Original (un-moved) occurrence date — the stable key. */
  occurrenceDate: ISODate;
  action: "skip" | "move";
  newDate: ISODate | null;
  newTime: WallTime | null;
}

export interface PrepStep {
  id: string;
  itemId: string;
  title: string;
  offsetDays: number;
}

export interface DateRange {
  /** Inclusive. */
  start: ISODate;
  /** Inclusive. */
  end: ISODate;
}

export interface Occurrence {
  itemId: string;
  /** Stable key: the original scheduled date, even if moved. Use this for completions/overrides. */
  occurrenceDate: ISODate;
  /** Effective (possibly moved) first day. */
  date: ISODate;
  /** Effective last day (inclusive); equals `date` for single-day occurrences. */
  endDate: ISODate;
  allDay: boolean;
  startTime: WallTime | null;
  endTime: WallTime | null;
  /** Instants for timed occurrences, resolved in the household timezone. */
  start: Date | null;
  end: Date | null;
  moved: boolean;
}

export interface PrepOccurrence {
  itemId: string;
  prepStepId: string;
  title: string;
  offsetDays: number;
  /** Stable key of the parent occurrence (original date). */
  occurrenceDate: ISODate;
  /** Effective date of the parent occurrence. */
  parentDate: ISODate;
  /** Date the prep step falls on: parentDate - offsetDays. */
  date: ISODate;
}
