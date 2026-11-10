"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteHat, saveHat, updateDisplayName, type SettingsResult } from "./actions";

const input = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";
const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const primary = "rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<SettingsResult>, success: string, after?: () => void) => {
    setMessage(null);
    start(async () => {
      const res = await fn();
      if (res.ok) {
        setMessage({ ok: true, text: success });
        after?.();
        router.refresh();
      } else setMessage({ ok: false, text: res.message });
    });
  };
  return { pending, message, run };
}

function Message({ m }: { m: { ok: boolean; text: string } | null }) {
  if (!m) return null;
  return (
    <span role={m.ok ? "status" : "alert"} className={`text-sm ${m.ok ? "text-green-700" : "text-red-700"}`}>
      {m.text}
    </span>
  );
}

export function DisplayNameForm({ initial }: { initial: string }) {
  const [name, setName] = useState(initial);
  const { pending, message, run } = useAction();
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateDisplayName(name), "Saved");
      }}
    >
      <label htmlFor="displayName" className="sr-only">
        Display name
      </label>
      <input id="displayName" className={`${input} w-56`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={pending || name.trim() === initial} className={primary}>
        {pending ? "Saving…" : "Save"}
      </button>
      <Message m={message} />
    </form>
  );
}

export interface HatValue {
  id?: string;
  name: string;
  color: string;
  defaultVisibility: "private" | "shared";
}

function HatRow({ hat, isNew = false, onDone }: { hat: HatValue; isNew?: boolean; onDone?: () => void }) {
  const [v, setV] = useState(hat);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, message, run } = useAction();
  const dirty = isNew || v.name !== hat.name || v.color !== hat.color || v.defaultVisibility !== hat.defaultVisibility;

  return (
    <li className="py-2">
      <form
        className="flex flex-wrap items-center gap-2"
        aria-label={isNew ? "New hat" : `Hat ${hat.name}`}
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveHat(v), isNew ? "Added" : "Saved", onDone);
        }}
      >
        <input type="color" aria-label="Color" className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-0.5" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} />
        <input aria-label="Hat name" className={`${input} w-40`} value={v.name} maxLength={30} placeholder="e.g. Wedding" onChange={(e) => setV({ ...v, name: e.target.value })} required />
        <select aria-label="Default visibility" className={input} value={v.defaultVisibility} onChange={(e) => setV({ ...v, defaultVisibility: e.target.value as "private" | "shared" })}>
          <option value="private">Private by default</option>
          <option value="shared">Shared by default</option>
        </select>
        <button type="submit" disabled={pending || !dirty} className={primary}>
          {pending ? "Saving…" : isNew ? "Add hat" : "Save"}
        </button>
        {isNew && onDone && (
          <button type="button" className={btn} onClick={onDone}>
            Cancel
          </button>
        )}
        {!isNew && !confirmDelete && (
          <button type="button" className="text-sm text-slate-500 underline hover:text-red-700" onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        )}
        {!isNew && confirmDelete && (
          <span className="inline-flex items-center gap-2 text-sm">
            Delete “{hat.name}”?
            <button type="button" disabled={pending} className="rounded-md bg-red-700 px-2 py-1 text-white disabled:opacity-60" onClick={() => run(() => deleteHat(hat.id!), "Deleted")}>
              Yes
            </button>
            <button type="button" className={btn} onClick={() => setConfirmDelete(false)}>
              No
            </button>
          </span>
        )}
        <Message m={message} />
      </form>
    </li>
  );
}

export function HatsEditor({ hats }: { hats: HatValue[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {hats.map((h) => (
          <HatRow key={`${h.id}:${h.name}:${h.color}:${h.defaultVisibility}`} hat={h} />
        ))}
        {adding && <HatRow hat={{ name: "", color: "#64748b", defaultVisibility: "private" }} isNew onDone={() => setAdding(false)} />}
      </ul>
      {!adding && (
        <button type="button" className={`${btn} mt-2`} onClick={() => setAdding(true)}>
          + Add hat
        </button>
      )}
      <p className="mt-2 text-xs text-slate-500">
        A hat&apos;s default visibility is used for new items; you can still change each item. Changes here don&apos;t affect existing items.
      </p>
    </div>
  );
}
