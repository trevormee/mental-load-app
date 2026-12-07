/**
 * Moving a one-off item to a new start (calendar drag). Pure and tested.
 *
 * Everything is household wall-clock: the start moves to `newDate` (and `newTime` for timed
 * items) and the end keeps the same length. No timezone math, so DST days behave like any other.
 */
import { addDays, diffDays, normalizeTime, type ISODate, type WallTime } from "@/lib/dates/isoDate";

export interface ShiftableItem {
  start_date: ISODate | null;
  end_date: ISODate | null;
  start_time: WallTime | null;
  end_time: WallTime | null;
}

export type ShiftPlan =
  | { ok: true; changes: { start_date: ISODate; end_date: ISODate | null; start_time: WallTime | null; end_time: WallTime | null } }
  | { ok: false; message: string };

const DAY_MIN = 24 * 60;
const toMin = (t: WallTime) => {
  const [h, m] = normalizeTime(t).split(":").map(Number) as [number, number];
  return h * 60 + m;
};
const fromMin = (m: number): WallTime => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function planShift(item: ShiftableItem, newDate: ISODate, newTime: WallTime | null): ShiftPlan {
  if (!item.start_date) return { ok: false, message: "This item has no date to move." };
  const days = diffDays(item.start_date, newDate);

  // All-day (or a drop without a time): the whole span moves by whole days; times stay as they are.
  if (item.start_time === null || newTime === null) {
    return {
      ok: true,
      changes: {
        start_date: newDate,
        end_date: item.end_date ? addDays(item.end_date, days) : null,
        start_time: item.start_time ? normalizeTime(item.start_time) : null,
        end_time: item.end_time ? normalizeTime(item.end_time) : null,
      },
    };
  }

  const start = normalizeTime(newTime);
  if (item.end_time === null) {
    return { ok: true, changes: { start_date: newDate, end_date: item.end_date ? addDays(item.end_date, days) : null, start_time: start, end_time: null } };
  }

  // Timed with an end: keep the duration (in minutes, measured from start date+time).
  const startMin = toMin(item.start_time);
  const endDay = item.end_date ?? item.start_date;
  const duration = diffDays(item.start_date, endDay) * DAY_MIN + toMin(item.end_time) - startMin;
  const endTotal = toMin(start) + duration; // minutes from the new start date's midnight
  const endDate = addDays(newDate, Math.floor(endTotal / DAY_MIN));
  const endTime = fromMin(((endTotal % DAY_MIN) + DAY_MIN) % DAY_MIN);

  if (item.end_date === null && endDate !== newDate) {
    return { ok: false, message: "That would make it end after midnight. Edit the item to change its times." };
  }
  return {
    ok: true,
    changes: { start_date: newDate, end_date: endDate === newDate ? null : endDate, start_time: start, end_time: endTime },
  };
}
