"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { DoneToggle } from "@/components/DoneToggle";
import { HatDot } from "@/components/HatChip";
import { OccurrenceControls, type OccurrenceChange } from "@/components/OccurrenceControls";
import type { CalendarEntry } from "@/lib/calendar/entries";
import { addDays, formatISODate, formatWallTime } from "@/lib/dates/isoDate";
import { ITEM_TYPE_LABELS } from "@/lib/items/input";

function whenText(e: CalendarEntry): string {
  const date = e.start.slice(0, 10);
  if (e.allDay) {
    const last = e.end ? addDays(e.end, -1) : date;
    return last !== date ? `${formatISODate(date, "EEE, MMM d")} – ${formatISODate(last, "EEE, MMM d, yyyy")}` : formatISODate(date, "EEE, MMM d, yyyy");
  }
  const start = `${formatISODate(date, "EEE, MMM d, yyyy")} · ${formatWallTime(e.start.slice(11, 16))}`;
  if (!e.end) return start;
  const endDate = e.end.slice(0, 10);
  const endTime = formatWallTime(e.end.slice(11, 16));
  return endDate === date ? `${start}–${endTime}` : `${start} – ${formatISODate(endDate, "EEE, MMM d")} ${endTime}`;
}

/** Details + "this date only" actions for a calendar entry. */
export function OccurrenceDialog({
  entry,
  hatName,
  hat,
  doneByName,
  checklist,
  nameOf,
  onClose,
  onChanged,
  onDoneChanged,
}: {
  entry: CalendarEntry;
  hatName: string;
  hat: { color: string; icon: string | null; show_color: boolean };
  doneByName: string | null;
  /** The occurrence's same-day checklist (empty for prep entries). */
  checklist: CalendarEntry[];
  nameOf: (userId: string | null) => string | null;
  onClose: () => void;
  onChanged: (change: OccurrenceChange) => void;
  onDoneChanged: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const prep = entry.kind === "prep";
  const date = entry.start.slice(0, 10);
  const time = entry.allDay ? null : entry.start.slice(11, 16);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-labelledby="occ-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-black/40"
    >
      <div className="space-y-4 p-5">
        <div className="flex items-start gap-2">
          <HatDot hat={hat} className="mt-2" />
          <div className="min-w-0 flex-1">
            <h2 id="occ-title" className="text-lg font-semibold break-words">
              {prep ? entry.title.slice(0, entry.title.length - ` (${entry.itemTitle})`.length) : entry.title}
            </h2>
            <p className="text-sm text-slate-600">{whenText(entry)}</p>
            <p className="text-xs text-slate-500">
              {hatName} · {ITEM_TYPE_LABELS[entry.itemType]}
              {entry.visibility === "shared" ? " · Shared" : " · Private"}
            </p>
            {prep && entry.parentDate && (
              <p className="mt-1 text-sm text-slate-700">
                Prep for <span className="font-medium">{entry.itemTitle}</span> on {formatISODate(entry.parentDate, "EEE, MMM d")}.
              </p>
            )}
            {!prep && entry.moved && (
              <p className="mt-1 text-sm text-amber-800">Moved from {formatISODate(entry.occurrenceDate, "EEE, MMM d")}.</p>
            )}
          </div>
          <button type="button" onClick={() => ref.current?.close()} className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="Close">
            ✕
          </button>
        </div>

        <DoneToggle
          key={`${entry.id}:${entry.done}`}
          target={{ itemId: entry.itemId, occurrenceDate: entry.occurrenceDate, prepStepId: entry.prepStepId }}
          done={entry.done}
          doneByName={doneByName}
          infoOnly={entry.infoOnly}
          allowNote
          onChanged={onDoneChanged}
        />

        {checklist.length > 0 && (
          <section>
            <h3 className="text-sm font-medium text-slate-700">
              Checklist · {checklist.filter((c) => c.done).length}/{checklist.length}
            </h3>
            <ul className="mt-1 space-y-1.5">
              {checklist.map((c) => (
                <li key={`${c.id}:${c.done}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className={`min-w-0 flex-1 break-words ${c.done ? "text-slate-400 line-through" : ""}`}>{c.title}</span>
                  <DoneToggle
                    target={{ itemId: c.itemId, occurrenceDate: c.occurrenceDate, prepStepId: c.prepStepId }}
                    done={c.done}
                    doneByName={nameOf(c.doneBy)}
                    doneWithParent={c.doneWithParent}
                    size="sm"
                    onChanged={onDoneChanged}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {!prep && entry.repeats && !entry.done && (
          <OccurrenceControls
            key={entry.id}
            itemId={entry.itemId}
            occurrenceDate={entry.occurrenceDate}
            date={date}
            time={time}
            moved={entry.moved}
            onChanged={(c) => {
              onChanged(c);
              ref.current?.close();
            }}
          />
        )}

        <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-sm">
          <Link href={`/items/${entry.itemId}`} className="text-blue-700 hover:underline">
            Open item
          </Link>
          <Link href={`/items/${entry.itemId}/edit`} className="text-blue-700 hover:underline">
            {entry.repeats ? "Edit series" : "Edit"}
          </Link>
        </div>
      </div>
    </dialog>
  );
}
