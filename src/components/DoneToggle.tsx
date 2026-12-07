"use client";

import { useState, useTransition } from "react";
import { markDone, markUndone, type CompletionTarget } from "@/app/(app)/items/completionActions";

/** "Mark done" (with optional note) / "Done ✓ · Undo" for one occurrence, prep step, or backlog item. */
export function DoneToggle({
  target,
  done,
  doneByName,
  size = "md",
  allowNote = false,
  infoOnly = false,
  doneWithParent = false,
  onChanged,
}: {
  target: CompletionTarget;
  done: boolean;
  doneByName?: string | null;
  size?: "sm" | "md";
  allowNote?: boolean;
  /** Informational date (e.g. a holiday): nothing to check off. */
  infoOnly?: boolean;
  /** Prep step / checklist item of an occurrence that is already done: nothing left to check. */
  doneWithParent?: boolean;
  onChanged: (done: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const pad = size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 text-sm";

  if (doneWithParent) {
    return (
      <span title="The item itself is done. Undo that to check this off separately." className={`inline-flex items-center gap-1 rounded-md bg-green-50 font-medium text-green-800 ${pad}`}>
        ✓ Done with item
      </span>
    );
  }

  // Already-checked info-only dates (from before the setting) still show Done/Undo below.
  if (infoOnly && !done) {
    return (
      <span title="Nothing to check off — change this in the item or its hat" className={`inline-flex items-center rounded-md bg-slate-100 text-slate-600 ${pad}`}>
        Info only
      </span>
    );
  }

  function run(next: boolean) {
    setError(null);
    start(async () => {
      const res = next ? await markDone(target, note) : await markUndone(target);
      if (res.ok) {
        setNote("");
        setNoteOpen(false);
        onChanged(next);
      } else {
        setError(res.message);
      }
    });
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {done ? (
          <>
            <span className={`inline-flex items-center gap-1 rounded-md bg-green-50 font-medium text-green-800 ${pad}`}>
              ✓ Done{doneByName ? ` by ${doneByName}` : ""}
            </span>
            <button type="button" disabled={pending} onClick={() => run(false)} className={`rounded-md text-slate-600 underline hover:text-slate-900 disabled:opacity-60 ${size === "sm" ? "text-xs" : "text-sm"}`}>
              {pending ? "Undoing…" : "Undo"}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(true)}
              className={`rounded-md bg-green-700 font-medium text-white hover:bg-green-800 disabled:opacity-60 ${pad}`}
            >
              {pending ? "Saving…" : "✓ Mark done"}
            </button>
            {allowNote && !noteOpen && (
              <button type="button" onClick={() => setNoteOpen(true)} className={`text-slate-600 underline ${size === "sm" ? "text-xs" : "text-sm"}`}>
                Add a note
              </button>
            )}
          </>
        )}
      </div>
      {!done && noteOpen && (
        <input
          aria-label="Note (optional)"
          placeholder="Note (optional), e.g. used the new brand"
          maxLength={500}
          className="block w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              run(true);
            }
          }}
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
