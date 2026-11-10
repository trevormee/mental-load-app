"use client";

import { useState, useTransition } from "react";
import { formatISODate } from "@/lib/dates/isoDate";
import { moveOccurrence, resetOccurrence, skipOccurrence, type OccurrenceResult } from "@/app/(app)/items/occurrenceActions";

const btn = "rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const input = "rounded-md border border-slate-300 bg-white px-2 py-1 text-sm";

export type OccurrenceChange = { kind: "skipped" | "moved" | "reset"; itemId: string; occurrenceDate: string };

/**
 * "This date only" controls for one occurrence of a repeating item: Skip, Move, Undo move.
 * `onChanged` runs after a successful change (e.g. to refetch the calendar).
 */
export function OccurrenceControls({
  itemId,
  occurrenceDate,
  date,
  time,
  moved,
  onChanged,
}: {
  itemId: string;
  /** Original (stable) occurrence date. */
  occurrenceDate: string;
  /** Effective date (may differ if moved). */
  date: string;
  /** Effective wall time, or null for all-day. */
  time: string | null;
  moved: boolean;
  onChanged: (change: OccurrenceChange) => void;
}) {
  const [moving, setMoving] = useState(false);
  const [newDate, setNewDate] = useState(date);
  const [newTime, setNewTime] = useState(time ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<OccurrenceResult>, kind: OccurrenceChange["kind"]) {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        setMoving(false);
        onChanged({ kind, itemId, occurrenceDate });
      } else {
        setError(res.message);
      }
    });
  }

  return (
    <div className="space-y-2">
      {!moving && (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={btn} disabled={pending} onClick={() => run(() => skipOccurrence(itemId, occurrenceDate), "skipped")}>
            Skip this date
          </button>
          <button type="button" className={btn} disabled={pending} onClick={() => setMoving(true)}>
            Move this date…
          </button>
          {moved && (
            <button type="button" className={btn} disabled={pending} onClick={() => run(() => resetOccurrence(itemId, occurrenceDate), "reset")}>
              Undo move (back to {formatISODate(occurrenceDate, "MMM d")})
            </button>
          )}
        </div>
      )}
      {moving && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => moveOccurrence(itemId, occurrenceDate, newDate, time ? newTime || null : null), "moved");
          }}
        >
          <label className="text-xs text-slate-600">
            New date
            <input type="date" required className={`${input} block`} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
          </label>
          {time && (
            <label className="text-xs text-slate-600">
              Time
              <input type="time" className={`${input} block`} value={newTime} onChange={(e) => setNewTime(e.target.value)} />
            </label>
          )}
          <button type="submit" disabled={pending} className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60">
            {pending ? "Moving…" : "Move"}
          </button>
          <button type="button" className={btn} onClick={() => setMoving(false)}>
            Cancel
          </button>
          <p className="w-full text-xs text-slate-500">Only this date changes. Prep steps follow the new date.</p>
        </form>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
