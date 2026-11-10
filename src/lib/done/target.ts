import { isISODate, type ISODate } from "@/lib/dates/isoDate";
import { isOccurrenceOf, type ExpandableItem } from "@/lib/occurrences";

/**
 * Checks that a completion targets something that exists:
 * - backlog items complete once, with no date and no prep step
 * - dated items complete per occurrence (original date); prep steps likewise
 * - goals don't complete (they use check-ins)
 * Returns an error message, or null if valid.
 */
export function completionTargetError(
  item: ExpandableItem,
  occurrenceDate: ISODate | null,
  prepStepId: string | null,
  skippedDates: ReadonlySet<ISODate> = new Set(),
): string | null {
  if (item.type === "goal") return "Goals are tracked with check-ins, not checked off.";
  if (item.type === "backlog") {
    if (occurrenceDate !== null || prepStepId !== null) return "Backlog items are checked off without a date.";
    return null;
  }
  if (occurrenceDate === null || !isISODate(occurrenceDate)) return "Pick which date you're checking off.";
  if (!isOccurrenceOf(item, occurrenceDate)) return "That date isn't part of this item's schedule.";
  if (skippedDates.has(occurrenceDate)) return "That date was skipped. Restore it first.";
  return null;
}
