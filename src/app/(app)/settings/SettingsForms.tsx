"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { HatDot } from "@/components/HatChip";
import { DEFAULT_HAT_COLOR, HAT_COLORS, HAT_EMOJI, paletteName } from "@/lib/hats/appearance";
import type { Theme } from "@/lib/theme";
import { ITEM_TYPES, ITEM_TYPE_LABELS } from "@/lib/items/input";
import type { ItemType } from "@/lib/occurrences";
import { deleteHat, saveHat, updateNewItemDefaults, updateTheme, updateDisplayName, type SettingsResult } from "./actions";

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

const THEME_LABELS: [Theme, string][] = [["system", "Match device"], ["light", "Light"], ["dark", "Dark"]];

export function ThemeForm({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);
  const { pending, message, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
        {THEME_LABELS.map(([t, label]) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={theme === t}
            disabled={pending}
            onClick={() => {
              setTheme(t);
              run(() => updateTheme(t), "Saved");
            }}
            className={`rounded px-3 py-1 text-sm ${theme === t ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Message m={message} />
    </div>
  );
}

/** Type and hat pre-selected on "New item". Empty = app default (Event / first hat). */
export function NewItemDefaultsForm({
  initialType,
  initialHatId,
  hats,
}: {
  initialType: ItemType | null;
  initialHatId: string | null;
  hats: { id: string; name: string; icon: string | null }[];
}) {
  const [type, setType] = useState(initialType ?? "");
  const [hatId, setHatId] = useState(initialHatId ?? "");
  const { pending, message, run } = useAction();
  const save = (t: string, h: string) =>
    run(() => updateNewItemDefaults({ type: (t || null) as ItemType | null, hatId: h || null }), "Saved");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="defaultType" className="sr-only">
        Default type
      </label>
      <select
        id="defaultType"
        className={input}
        value={type}
        disabled={pending}
        onChange={(e) => {
          setType(e.target.value);
          save(e.target.value, hatId);
        }}
      >
        <option value="">Type: Event (default)</option>
        {ITEM_TYPES.map((t) => (
          <option key={t} value={t}>
            Type: {ITEM_TYPE_LABELS[t]}
          </option>
        ))}
      </select>
      <label htmlFor="defaultHat" className="sr-only">
        Default hat
      </label>
      <select
        id="defaultHat"
        className={input}
        value={hatId}
        disabled={pending}
        onChange={(e) => {
          setHatId(e.target.value);
          save(type, e.target.value);
        }}
      >
        <option value="">Hat: first in the list</option>
        {hats.map((h) => (
          <option key={h.id} value={h.id}>
            Hat: {h.icon ? `${h.icon} ` : ""}
            {h.name}
          </option>
        ))}
      </select>
      <Message m={message} />
    </div>
  );
}

export interface HatValue {
  id?: string;
  name: string;
  color: string;
  icon: string | null;
  showColor: boolean;
  infoOnly: boolean;
  defaultVisibility: "private" | "shared";
}

const sameHat = (a: HatValue, b: HatValue) =>
  a.name === b.name &&
  a.color.toLowerCase() === b.color.toLowerCase() &&
  a.icon === b.icon &&
  a.showColor === b.showColor &&
  a.infoOnly === b.infoOnly &&
  a.defaultVisibility === b.defaultVisibility;

/** Color swatches (10 base colors + custom) and an emoji grid. */
function HatLookPicker({ v, onChange }: { v: HatValue; onChange: (patch: Partial<HatValue>) => void }) {
  const custom = paletteName(v.color) === null;
  const swatch = "size-7 rounded-full border-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-slate-900";
  return (
    <div className="mt-2 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
      <fieldset>
        <legend className="text-xs font-medium text-slate-600">Color</legend>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {HAT_COLORS.map((c) => {
            const on = c.hex === v.color.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                aria-label={c.name}
                aria-pressed={on}
                onClick={() => onChange({ color: c.hex })}
                className={`${swatch} ${on ? "border-slate-900" : "border-transparent"}`}
                style={{ backgroundColor: c.hex }}
              />
            );
          })}
          <label
            title="Custom color"
            className={`${swatch} relative cursor-pointer overflow-hidden ${custom ? "border-slate-900" : "border-transparent"}`}
            style={{ background: custom ? v.color : "conic-gradient(#dc2626, #d97706, #16a34a, #0891b2, #2563eb, #7c3aed, #db2777, #dc2626)" }}
          >
            <span className="sr-only">Custom color</span>
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={v.color} onChange={(e) => onChange({ color: e.target.value })} />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xs font-medium text-slate-600">Icon (optional)</legend>
        <div className="mt-1.5 space-y-1.5">
          <button
            type="button"
            aria-pressed={v.icon === null}
            onClick={() => onChange({ icon: null })}
            className={`rounded-md border px-2 py-1 text-xs ${v.icon === null ? "border-slate-900 bg-white text-slate-900" : "border-slate-300 bg-white text-slate-600"}`}
          >
            No icon (color dot)
          </button>
          {HAT_EMOJI.map((g) => (
            <div key={g.group} className="flex flex-wrap items-center gap-1" role="group" aria-label={g.group}>
              {g.emoji.map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-label={`Icon ${e}`}
                  aria-pressed={v.icon === e}
                  onClick={() => onChange({ icon: e })}
                  className={`flex size-8 items-center justify-center rounded-md border text-lg leading-none ${v.icon === e ? "border-slate-900 bg-white" : "border-transparent hover:bg-white"}`}
                >
                  {e}
                </button>
              ))}
            </div>
          ))}
        </div>
      </fieldset>

      {v.icon && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={v.showColor} onChange={(e) => onChange({ showColor: e.target.checked })} />
          Show the color behind the icon
        </label>
      )}
    </div>
  );
}

function HatRow({ hat, isNew = false, onDone }: { hat: HatValue; isNew?: boolean; onDone?: () => void }) {
  const [v, setV] = useState(hat);
  const [lookOpen, setLookOpen] = useState(isNew);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, message, run } = useAction();
  const dirty = isNew || !sameHat(v, hat);

  return (
    <li className="py-2">
      <form
        aria-label={isNew ? "New hat" : `Hat ${hat.name}`}
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveHat(v), isNew ? "Added" : "Saved", onDone);
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={lookOpen}
            aria-label="Color and icon"
            title="Color and icon"
            onClick={() => setLookOpen((o) => !o)}
            className="flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-600 hover:bg-slate-50"
          >
            <HatDot hat={v} />
            <span aria-hidden>{lookOpen ? "▴" : "▾"}</span>
          </button>
          <input aria-label="Hat name" className={`${input} w-40`} value={v.name} maxLength={30} placeholder="e.g. Holidays" onChange={(e) => setV({ ...v, name: e.target.value })} required />
          <select aria-label="Default visibility" className={input} value={v.defaultVisibility} onChange={(e) => setV({ ...v, defaultVisibility: e.target.value as "private" | "shared" })}>
            <option value="private">Private by default</option>
            <option value="shared">Shared by default</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-sm text-slate-700" title="For dates like holidays: shown on the calendar and in Review, but there's nothing to mark done">
            <input type="checkbox" checked={v.infoOnly} onChange={(e) => setV({ ...v, infoOnly: e.target.checked })} />
            Info only
          </label>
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
        </div>
        {lookOpen && <HatLookPicker v={v} onChange={(patch) => setV((prev) => ({ ...prev, ...patch }))} />}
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
          <HatRow key={`${h.id}:${h.name}:${h.color}:${h.icon}:${h.showColor}:${h.infoOnly}:${h.defaultVisibility}`} hat={h} />
        ))}
        {adding && <HatRow hat={{ name: "", color: DEFAULT_HAT_COLOR, icon: null, showColor: true, infoOnly: false, defaultVisibility: "private" }} isNew onDone={() => setAdding(false)} />}
      </ul>
      {!adding && (
        <button type="button" className={`${btn} mt-2`} onClick={() => setAdding(true)}>
          + Add hat
        </button>
      )}
      <p className="mt-2 text-xs text-slate-500">
        A hat&apos;s default visibility is used for new items; you can still change each item, and changing it here doesn&apos;t affect existing
        items. <strong className="font-medium">Info only</strong> hats (e.g. Holidays) show their dates without a &ldquo;Mark done&rdquo; button, for
        existing items too, unless an item overrides it. Their prep steps still get a check-off.
      </p>
    </div>
  );
}
