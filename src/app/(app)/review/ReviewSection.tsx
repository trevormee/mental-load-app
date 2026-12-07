"use client";

import { useSyncExternalStore } from "react";

/**
 * A Review section. With `doneToggle`, it gets a "Hide done / Show done" switch that hides
 * every `li[data-done]` inside it (CSS in globals.css). The choice is remembered per section
 * on this device; storage failures just fall back to showing everything.
 */

const KEY = (id: string) => `review.hideDone.${id}`;
const listeners = new Set<() => void>();

function readHidden(id: string): boolean {
  try {
    return window.localStorage.getItem(KEY(id)) === "1";
  } catch {
    return false;
  }
}

function writeHidden(id: string, hide: boolean) {
  try {
    if (hide) window.localStorage.setItem(KEY(id), "1");
    else window.localStorage.removeItem(KEY(id));
  } catch {
    // Private mode etc.: the toggle still works until the page reloads.
    memory.set(id, hide);
  }
  listeners.forEach((l) => l());
}

const memory = new Map<string, boolean>();

function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}

export function ReviewSection({
  title,
  hint,
  tone = "plain",
  doneToggle,
  children,
}: {
  title: string;
  hint?: string;
  tone?: "plain" | "warn";
  /** Section id (for remembering the choice) and how many done rows it holds. */
  doneToggle?: { id: string; doneCount: number };
  children: React.ReactNode;
}) {
  const id = doneToggle?.id ?? "";
  const hidden = useSyncExternalStore(
    subscribe,
    () => (id ? (memory.get(id) ?? readHidden(id)) : false),
    () => false,
  );
  const showToggle = doneToggle !== undefined && (doneToggle.doneCount > 0 || hidden);

  return (
    <section
      data-hide-done={hidden || undefined}
      className={`review-section rounded-lg border p-4 ${tone === "warn" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-white"}`}
    >
      <div className="flex flex-wrap items-start gap-x-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        {showToggle && (
          <button
            type="button"
            aria-pressed={hidden}
            onClick={() => writeHidden(id, !hidden)}
            className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs whitespace-nowrap text-slate-700 hover:bg-slate-50"
          >
            {hidden ? `Show done (${doneToggle!.doneCount})` : "Hide done"}
          </button>
        )}
      </div>
      <div className="mt-2">
        {children}
        {doneToggle && <p className="review-all-done text-sm text-slate-500">All done here. ✓</p>}
      </div>
    </section>
  );
}
