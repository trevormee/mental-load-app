import { normalizeTime, type ISODate, type WallTime } from "@/lib/dates/isoDate";

export type MovePlan =
  | { kind: "reset" }
  | { kind: "move"; newDate: ISODate | null; newTime: WallTime | null };

/**
 * Decides what override a "move this date" request becomes.
 * - All-day items stay all-day (a requested time is ignored).
 * - Timed items keep their time unless a different one is given.
 * - Moving back to the original date and time means "no override" (reset).
 * - Only the parts that differ are stored (`new_date` / `new_time` may be null).
 */
export function planMove(
  occurrenceDate: ISODate,
  originalTime: WallTime | null,
  newDate: ISODate,
  newTime: WallTime | null,
): MovePlan {
  const orig = originalTime ? normalizeTime(originalTime) : null;
  const time = orig && newTime ? normalizeTime(newTime) : null;
  const sameDate = newDate === occurrenceDate;
  const sameTime = time === null || time === orig;
  if (sameDate && sameTime) return { kind: "reset" };
  return { kind: "move", newDate: sameDate ? null : newDate, newTime: sameTime ? null : time };
}
