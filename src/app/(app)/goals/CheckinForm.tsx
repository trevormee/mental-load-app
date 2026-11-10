"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteCheckin, saveCheckin } from "./actions";

export interface PeriodOption {
  start: string;
  label: string;
  /** Existing reading for this period, if any. */
  value: number | null;
  note: string | null;
}

/** Record a reading for the current (or a recent) period. */
export function CheckinForm({ itemId, unit, periods }: { itemId: string; unit: string; periods: PeriodOption[] }) {
  const router = useRouter();
  const [period, setPeriod] = useState(periods[0]!.start);
  const current = periods.find((p) => p.start === period)!;
  const [value, setValue] = useState(current.value?.toString() ?? "");
  const [note, setNote] = useState(current.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function choose(p: string) {
    const opt = periods.find((x) => x.start === p)!;
    setPeriod(p);
    setValue(opt.value?.toString() ?? "");
    setNote(opt.note ?? "");
    setSaved(false);
  }

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const n = Number(value);
        if (value.trim() === "" || !Number.isFinite(n)) {
          setError("Enter a number.");
          return;
        }
        start(async () => {
          const res = await saveCheckin(itemId, period, n, note);
          if (res.ok) {
            setSaved(true);
            router.refresh();
          } else setError(res.message);
        });
      }}
    >
      <label className="text-xs text-slate-600">
        Period
        <select className="block rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" value={period} onChange={(e) => choose(e.target.value)}>
          {periods.map((p) => (
            <option key={p.start} value={p.start}>
              {p.label}
              {p.value !== null ? " ✓" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-slate-600">
        Reading ({unit})
        <input
          type="number"
          step="any"
          inputMode="decimal"
          required
          className="block w-28 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <label className="min-w-40 flex-1 text-xs text-slate-600">
        Note (optional)
        <input className="block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" disabled={pending} className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : current.value !== null ? "Update" : "Check in"}
      </button>
      {saved && !pending && <span role="status" className="text-sm text-green-700">Saved</span>}
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}

export function DeleteCheckinButton({ id, itemId }: { id: string; itemId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label="Delete check-in"
      className="text-xs text-slate-500 underline hover:text-slate-800 disabled:opacity-60"
      onClick={() =>
        start(async () => {
          await deleteCheckin(id, itemId);
          router.refresh();
        })
      }
    >
      {pending ? "…" : "Delete"}
    </button>
  );
}
