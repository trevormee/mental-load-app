import type { Database } from "@/lib/db/database.types";
import { formatISODate, formatWallTime } from "@/lib/dates/isoDate";
import type { ExpandableItem, OccurrenceOverride, PrepStep } from "@/lib/occurrences";
import { describeRrule } from "@/lib/recurrence/presets";

export type ItemRow = Database["public"]["Tables"]["items"]["Row"];
export type PrepStepRow = Database["public"]["Tables"]["prep_steps"]["Row"];
export type OverrideRow = Database["public"]["Tables"]["occurrence_overrides"]["Row"];

export function toOverride(row: OverrideRow): OccurrenceOverride {
  return {
    itemId: row.item_id,
    occurrenceDate: row.occurrence_date,
    action: row.action as "skip" | "move",
    newDate: row.new_date,
    newTime: row.new_time,
  };
}

export function toExpandable(row: ItemRow): ExpandableItem {
  return {
    id: row.id,
    type: row.type as ExpandableItem["type"],
    status: row.status as ExpandableItem["status"],
    startDate: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    rrule: row.rrule,
    rruleUntil: row.rrule_until,
  };
}

export function toPrepStep(row: PrepStepRow): PrepStep {
  return { id: row.id, itemId: row.item_id, title: row.title, offsetDays: row.offset_days };
}

const LONG = "EEE, MMM d, yyyy";
const SHORT = "MMM d, yyyy";

function timeRange(start: string | null, end: string | null): string {
  if (!start) return "";
  return end ? `${formatWallTime(start)}–${formatWallTime(end)}` : formatWallTime(start);
}

/** One-line "when" summary for lists and detail headers. */
export function describeWhen(row: Pick<ItemRow, "type" | "start_date" | "end_date" | "start_time" | "end_time" | "rrule" | "rrule_until" | "priority">): string {
  const times = timeRange(row.start_time, row.end_time);
  switch (row.type) {
    case "event": {
      if (!row.start_date) return "";
      if (row.end_date) {
        const span = `${formatISODate(row.start_date, "EEE, MMM d")} – ${formatISODate(row.end_date, LONG)}`;
        return times ? `${span} · ${times}` : span;
      }
      return [formatISODate(row.start_date, LONG), times || "All day"].join(" · ");
    }
    case "recurring": {
      if (!row.start_date || !row.rrule) return "";
      const parts = [describeRrule(row.rrule, row.start_date)];
      if (times) parts.push(times);
      parts.push(`from ${formatISODate(row.start_date, SHORT)}`);
      if (row.rrule_until) parts.push(`until ${formatISODate(row.rrule_until, SHORT)}`);
      return parts.join(" · ");
    }
    case "deadline": {
      if (!row.start_date) return "";
      const due = `Due ${formatISODate(row.start_date, LONG)}`;
      if (!row.rrule) return due;
      const repeat = describeRrule(row.rrule);
      return `${due} · repeats ${repeat.charAt(0).toLowerCase()}${repeat.slice(1)}`;
    }
    case "goal":
      return "Goal";
    case "backlog":
      return row.priority != null ? `Backlog · priority ${row.priority}` : "Backlog · unscheduled";
    default:
      return "";
  }
}

/** "on the day", "3 days before", "2 weeks before". */
export function describeOffset(days: number): string {
  if (days === 0) return "on the day";
  if (days % 7 === 0) {
    const w = days / 7;
    return `${w} week${w === 1 ? "" : "s"} before`;
  }
  return `${days} day${days === 1 ? "" : "s"} before`;
}
