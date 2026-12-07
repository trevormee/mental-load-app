"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { addDays, formatISODate, formatWallTime } from "@/lib/dates/isoDate";
import { DATED_TYPES, ITEM_TYPES, ITEM_TYPE_LABELS, MAX_PREP_OFFSET_DAYS, parseItemInput } from "@/lib/items/input";
import type { HatRow, MemberRow } from "@/lib/items/queries";
import { describeOffset } from "@/lib/items/describe";
import { hatPrefix } from "@/lib/hats/appearance";
import { expandItem, expandPrepSteps, type ItemType } from "@/lib/occurrences";
import { defaultRecurrence, toRrule } from "@/lib/recurrence/presets";
import { describeGoal, type GoalDirection, type GoalPeriod } from "@/lib/goals/goals";
import { saveItem, type SaveItemState } from "./actions";
import { newKey, type ChecklistDraft, type EditorValues, type PrepStepDraft } from "./editorState";
import { RecurrencePicker } from "./RecurrencePicker";
import { Field, inputCls } from "./ui";

const TYPE_HELP: Record<ItemType, string> = {
  event: "Happens on a date (or a few days, like a trip).",
  recurring: "Repeats on a schedule, like monthly meds.",
  deadline: "Something due by a date. Can repeat yearly.",
  goal: "Something you're working toward, with a regular check-in.",
  backlog: "Someday tasks with no date yet.",
};

function stepOffsetDays(s: PrepStepDraft): number {
  const n = Number(s.amount);

  if (!Number.isFinite(n)) return NaN;

  const multipliers = {
    days: 1,
    weeks: 7,
    months: 30,
  };

  return Math.round(n) * multipliers[s.unit];
}

/** Converts editor state into the payload `parseItemInput` expects. */
function toPayload(v: EditorValues) {
  const timed = (v.type === "event" || v.type === "recurring") && !v.allDay;
  return {
    type: v.type,
    title: v.title,
    notes: v.notes,
    hatId: v.hatId,
    visibility: v.visibility,
    assignedTo: v.assignedTo || null,
    infoOnly: v.infoOnly === "hat" ? null : v.infoOnly === "yes",
    startDate: v.startDate || null,
    endDate: v.multiDay ? v.endDate || null : null,
    startTime: timed ? v.startTime || null : null,
    endTime: timed ? v.endTime || null : null,
    rrule: v.repeat ? toRrule(v.repeat) : null,
    rruleUntil: v.rruleUntil || null,
    priority: v.priority === "" ? null : Number(v.priority),
    // Prep steps first, then the checklist (offset 0); the order becomes each step's sort_order.
    prepSteps: [
      ...v.prepSteps.map((s) => ({ ...(s.id ? { id: s.id } : {}), title: s.title, offsetDays: stepOffsetDays(s) })),
      ...v.checklist.map((c) => ({ ...(c.id ? { id: c.id } : {}), title: c.title, offsetDays: 0 })),
    ],
    goal:
      v.type === "goal"
        ? {
            targetValue: v.goalTarget === "" ? Number.NaN : Number(v.goalTarget),
            unit: v.goalUnit,
            direction: v.goalDirection,
            period: v.goalPeriod,
            baselineValue: v.goalBaseline === "" ? null : Number(v.goalBaseline),
            year: v.goalYear === "" ? null : Number(v.goalYear),
          }
        : null,
  };
}

const DIRECTION_LABELS: Record<GoalDirection, string> = {
  decrease: "Go down (e.g. lose weight)",
  increase: "Go up (e.g. save money)",
  maintain: "Stay steady (within ± target)",
};
const PERIOD_LABELS: Record<GoalPeriod, string> = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" };

export function ItemEditor({
  initial,
  hats,
  members,
  canChangeVisibility,
  today,
  tz,
}: {
  initial: EditorValues;
  hats: HatRow[];
  members: MemberRow[];
  canChangeVisibility: boolean;
  today: string;
  tz: string;
}) {
  const [v, setV] = useState<EditorValues>(initial);
  const [state, formAction, pending] = useActionState<SaveItemState, FormData>(saveItem, { status: "idle" });
  const errors = state.status === "error" ? state.errors : {};
  const set = <K extends keyof EditorValues>(k: K, val: EditorValues[K]) => setV((prev) => ({ ...prev, [k]: val }));

  const dated = DATED_TYPES.includes(v.type);
  const hasTimes = v.type === "event" || v.type === "recurring";
  const canRepeat = v.type === "recurring" || v.type === "deadline";
  const hat = hats.find((h) => h.id === v.hatId);
  const payload = toPayload(v);

  function changeType(type: ItemType) {
    setV((prev) => {
      const next = { ...prev, type };
      if (type === "recurring" && !prev.repeat) next.repeat = defaultRecurrence("monthlyDay", prev.startDate || today);
      if (type === "event") next.repeat = null;
      if (DATED_TYPES.includes(type) && !prev.startDate) next.startDate = today;
      return next;
    });
  }

  function changeHat(hatId: string) {
    const h = hats.find((x) => x.id === hatId);
    setV((prev) => ({
      ...prev,
      hatId,
      visibility: prev.visibilityTouched || !h ? prev.visibility : (h.default_visibility as "private" | "shared"),
    }));
  }

  function updateStep(key: string, patch: Partial<PrepStepDraft>) {
    set("prepSteps", v.prepSteps.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  }

  function updateCheck(key: string, patch: Partial<ChecklistDraft>) {
    set("checklist", v.checklist.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  }

  // Live preview of the next few dates, using the same engine as the calendar.
  const preview = useMemo(() => {
    const parsed = parseItemInput(payload);
    if (!parsed.success || !parsed.data.startDate) return null;
    const d = parsed.data;
    const item = {
      id: "preview", type: d.type, status: "active" as const, startDate: d.startDate, endDate: d.endDate,
      startTime: d.startTime, endTime: d.endTime, rrule: d.rrule, rruleUntil: d.rruleUntil,
    };
    const from = d.startDate! < today ? today : d.startDate!;
    try {
      const occ = expandItem(item, [], { start: from, end: addDays(from, 3 * 366) }, tz).slice(0, 5);
      const steps = d.prepSteps.map((s, i) => ({ id: `s${i}`, itemId: "preview", title: s.title, offsetDays: s.offsetDays }));
      const first = occ[0];
      const prep = first
        ? expandPrepSteps(item, steps, [], { start: addDays(first.date, -MAX_PREP_OFFSET_DAYS), end: first.date }, tz).filter(
            (p) => p.occurrenceDate === first.occurrenceDate,
          )
        : [];
      return { occ, prep };
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(payload), today, tz]);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="id" value={v.id ?? ""} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      {errors.form && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {errors.form}
        </p>
      )}

      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Type</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {ITEM_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={v.type === t}
              onClick={() => changeType(t)}
              className={`rounded-md border px-3 py-1.5 text-sm ${v.type === t ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {ITEM_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">{TYPE_HELP[v.type]}</p>
      </fieldset>

      <Field label="Title" htmlFor="title" error={errors.title}>
        <input id="title" className={inputCls} value={v.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required autoFocus={!v.id} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hat" htmlFor="hat" error={errors.hatId}>
          <select id="hat" className={inputCls} value={v.hatId} onChange={(e) => changeHat(e.target.value)}>
            {hats.map((h) => (
              <option key={h.id} value={h.id}>
                {`${hatPrefix(h)}${h.name}`}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Visibility"
          htmlFor="visibility"
          hint={
            !canChangeVisibility
              ? "Only the person who created this item can change who sees it."
              : !v.visibilityTouched && hat
                ? `Following the ${hat.name} hat's default.`
                : undefined
          }
        >
          <select
            id="visibility"
            className={inputCls}
            value={v.visibility}
            disabled={!canChangeVisibility}
            onChange={(e) => setV((p) => ({ ...p, visibility: e.target.value as "private" | "shared", visibilityTouched: true }))}
          >
            <option value="private">Private (only me)</option>
            <option value="shared">Shared with household</option>
          </select>
        </Field>
      </div>

      {v.visibility === "shared" && members.length > 1 && (
        <Field label="Assigned to" htmlFor="assignee" error={errors.assignedTo}>
          <select id="assignee" className={inputCls} value={v.assignedTo} onChange={(e) => set("assignedTo", e.target.value)}>
            <option value="">Nobody in particular</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </Field>
      )}

      {dated && (
        <Field
          label="Check-off"
          htmlFor="infoOnly"
          hint={v.infoOnly === "hat" && hat ? `Following the ${hat.name} hat: ${hat.info_only ? "info only" : "needs a check-off"}.` : "Info only is for dates like holidays. Prep steps always get a check-off."}
        >
          <select id="infoOnly" className={inputCls} value={v.infoOnly} onChange={(e) => set("infoOnly", e.target.value as EditorValues["infoOnly"])}>
            <option value="hat">Use the hat&apos;s setting{hat ? ` (${hat.info_only ? "info only" : "needs check-off"})` : ""}</option>
            <option value="no">Needs a check-off</option>
            <option value="yes">Info only — nothing to check off</option>
          </select>
        </Field>
      )}

      {dated && (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={v.type === "deadline" ? "Due date" : v.type === "recurring" ? "Starts" : v.multiDay ? "First day" : "Date"}
              htmlFor="startDate"
              error={errors.startDate}
            >
              <input id="startDate" type="date" className={inputCls} value={v.startDate} onChange={(e) => set("startDate", e.target.value)} required />
            </Field>
            {hasTimes && v.multiDay && (
              <Field label="Last day" htmlFor="endDate" error={errors.endDate}>
                <input id="endDate" type="date" className={inputCls} value={v.endDate} min={v.startDate || undefined} onChange={(e) => set("endDate", e.target.value)} />
              </Field>
            )}
          </div>

          {hasTimes && (
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={v.multiDay} onChange={(e) => set("multiDay", e.target.checked)} />
                Spans multiple days
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={v.allDay} onChange={(e) => set("allDay", e.target.checked)} />
                All day
              </label>
            </div>
          )}

          {hasTimes && !v.allDay && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={v.multiDay ? "Start time (first day)" : "Start time"} htmlFor="startTime" error={errors.startTime}>
                <input id="startTime" type="time" className={inputCls} value={v.startTime} onChange={(e) => set("startTime", e.target.value)} required />
              </Field>
              <Field label={v.multiDay ? "End time (last day)" : "End time"} htmlFor="endTime" error={errors.endTime} hint="Optional">
                <input id="endTime" type="time" className={inputCls} value={v.endTime} onChange={(e) => set("endTime", e.target.value)} />
              </Field>
            </div>
          )}

          {canRepeat && (
            <Field label="Repeats" error={errors.rrule}>
              <RecurrencePicker value={v.repeat} onChange={(r) => set("repeat", r)} startDate={v.startDate} today={today} allowNone={v.type === "deadline"} />
            </Field>
          )}

          {canRepeat && v.repeat && (
            <Field label="Repeat ends" htmlFor="until" error={errors.rruleUntil} hint="Optional. Leave blank to repeat forever.">
              <input id="until" type="date" className={inputCls} value={v.rruleUntil} min={v.startDate || undefined} onChange={(e) => set("rruleUntil", e.target.value)} />
            </Field>
          )}

          {preview && preview.occ.length > 0 && (
            <div className="text-sm">
              <p className="font-medium text-slate-700">{v.repeat ? "Next dates" : "Scheduled"}</p>
              <ul className="mt-1 space-y-0.5 text-slate-600">
                {preview.occ.map((o) => (
                  <li key={o.occurrenceDate}>
                    {formatISODate(o.date, "EEE, MMM d, yyyy")}
                    {o.endDate !== o.date && ` – ${formatISODate(o.endDate, "EEE, MMM d")}`}
                    {o.startTime && ` · ${formatWallTime(o.startTime)}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview && preview.occ.length === 0 && <p className="text-sm text-amber-800">No upcoming dates. This is entirely in the past.</p>}
        </section>
      )}

      {v.type === "goal" && (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-sm text-slate-600">
            Each check-in records a reading (your weight, your savings balance…). Progress is the change between readings.
          </p>
          {errors.goal && <p role="alert" className="text-sm text-red-700">{errors.goal}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Direction" htmlFor="goalDirection">
              <select id="goalDirection" className={inputCls} value={v.goalDirection} onChange={(e) => set("goalDirection", e.target.value as GoalDirection)}>
                {(Object.keys(DIRECTION_LABELS) as GoalDirection[]).map((d) => (
                  <option key={d} value={d}>{DIRECTION_LABELS[d]}</option>
                ))}
              </select>
            </Field>
            <Field label="Check in" htmlFor="goalPeriod">
              <select id="goalPeriod" className={inputCls} value={v.goalPeriod} onChange={(e) => set("goalPeriod", e.target.value as GoalPeriod)}>
                {(Object.keys(PERIOD_LABELS) as GoalPeriod[]).map((p) => (
                  <option key={p} value={p}>{PERIOD_LABELS[p]}</option>
                ))}
              </select>
            </Field>
            <Field
              label={v.goalDirection === "maintain" ? "Allowed range (±)" : `Target change per ${v.goalPeriod.replace("ly", "")}`}
              htmlFor="goalTarget"
            >
              <input id="goalTarget" type="number" step="any" min="0" inputMode="decimal" className={inputCls} value={v.goalTarget} onChange={(e) => set("goalTarget", e.target.value)} required />
            </Field>
            <Field label="Unit" htmlFor="goalUnit" hint="e.g. lbs, $, miles, books">
              <input id="goalUnit" list="goal-units" className={inputCls} value={v.goalUnit} maxLength={20} onChange={(e) => set("goalUnit", e.target.value)} required />
              <datalist id="goal-units">
                {["lbs", "$", "miles", "km", "hours", "books", "%"].map((u) => <option key={u} value={u} />)}
              </datalist>
            </Field>
            <Field
              label={v.goalDirection === "maintain" ? "Value to stay near" : "Starting reading"}
              htmlFor="goalBaseline"
              hint={v.goalDirection === "maintain" ? "Optional. Defaults to your first check-in." : "Optional. Otherwise your first check-in is the start."}
            >
              <input id="goalBaseline" type="number" step="any" inputMode="decimal" className={inputCls} value={v.goalBaseline} onChange={(e) => set("goalBaseline", e.target.value)} />
            </Field>
            <Field label="Goal year" htmlFor="goalYear" hint="Optional, for the yearly review.">
              <input id="goalYear" type="number" min={2000} max={2100} className={inputCls} value={v.goalYear} onChange={(e) => set("goalYear", e.target.value)} />
            </Field>
          </div>
          {Number(v.goalTarget) > 0 && v.goalUnit.trim() && (
            <p className="text-sm font-medium text-slate-700">
              {describeGoal({
                targetValue: Number(v.goalTarget),
                unit: v.goalUnit.trim(),
                direction: v.goalDirection,
                period: v.goalPeriod,
                baselineValue: v.goalBaseline === "" ? null : Number(v.goalBaseline),
              })}
            </p>
          )}
        </section>
      )}

      {v.type === "backlog" && (
        <Field label="Priority" htmlFor="priority" hint="Optional. Lower numbers come first." error={errors.priority}>
          <input id="priority" type="number" min={0} max={1000} className={`${inputCls} w-32`} value={v.priority} onChange={(e) => set("priority", e.target.value)} />
        </Field>
      )}

      {dated && (
        <section>
          <h2 className="text-sm font-medium text-slate-700">Prep steps</h2>
          <p className="text-xs text-slate-500">Things to start before the date, e.g. &ldquo;Shop quotes, 6 weeks before&rdquo;. For things to do on the day itself, use the checklist below.</p>
          {errors.prepSteps && v.prepSteps.length > 0 && <p role="alert" className="mt-1 text-sm text-red-700">{errors.prepSteps}</p>}
          <ul className="mt-2 space-y-2">
            {v.prepSteps.map((s, i) => {
              const days = stepOffsetDays(s);
              const example = preview?.prep.find((p) => p.prepStepId === `s${i}`);
              return (
                <li key={s.key} className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label="Prep step title"
                    placeholder="What to do"
                    className={`${inputCls} min-w-40 flex-1`}
                    value={s.title}
                    onChange={(e) => updateStep(s.key, { title: e.target.value })}
                  />
                  <input
                    aria-label="How long before"
                    type="number"
                    min={1}
                    className={`${inputCls} w-20`}
                    value={s.amount}
                    onChange={(e) => updateStep(s.key, { amount: e.target.value })}
                  />
                  <select aria-label="Unit" className={`${inputCls} w-auto`} value={s.unit} onChange={(e) => updateStep(s.key, { unit: e.target.value as "days" | "weeks" | "months"})}>
                    <option value="days">days before</option>
                    <option value="weeks">weeks before</option>
                    <option value= "months">months before</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => set("prepSteps", v.prepSteps.filter((x) => x.key !== s.key))}
                    className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
                    aria-label={`Remove prep step ${s.title || i + 1}`}
                  >
                    Remove
                  </button>
                  {example && Number.isFinite(days) && (
                    <span className="w-full text-xs text-slate-500">
                      {describeOffset(days)} → {formatISODate(example.date, "EEE, MMM d")} for the {formatISODate(example.parentDate, "MMM d")} date
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => {
              // Start from the previous step's "N days/weeks/months before" (1 week for the first).
              const last = v.prepSteps.at(-1);
              set("prepSteps", [...v.prepSteps, { key: newKey(), title: "", amount: last?.amount || "1", unit: last?.unit ?? "weeks" }]);
            }}
            className="mt-2 rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            + Add prep step
          </button>
        </section>
      )}

      {dated && (
        <section>
          <h2 className="text-sm font-medium text-slate-700">Checklist</h2>
          <p className="text-xs text-slate-500">
            Steps to check off on the day itself, e.g. &ldquo;Check bank charges&rdquo;. They show under the item, not as separate calendar entries.
          </p>
          {errors.prepSteps && v.prepSteps.length === 0 && <p role="alert" className="mt-1 text-sm text-red-700">{errors.prepSteps}</p>}
          <ul className="mt-2 space-y-2">
            {v.checklist.map((c, i) => (
              <li key={c.key} className="flex items-center gap-2">
                <input
                  aria-label={`Checklist item ${i + 1}`}
                  placeholder="What to do"
                  className={`${inputCls} min-w-40 flex-1`}
                  value={c.title}
                  onChange={(e) => updateCheck(c.key, { title: e.target.value })}
                  onKeyDown={(e) => {
                    // Enter adds the next item instead of submitting the form.
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (c.title.trim() && i === v.checklist.length - 1) {
                        set("checklist", [...v.checklist, { key: newKey(), title: "" }]);
                        requestAnimationFrame(() => document.getElementById(`check-${v.checklist.length}`)?.focus());
                      }
                    }
                  }}
                  id={`check-${i}`}
                />
                <button
                  type="button"
                  onClick={() => set("checklist", v.checklist.filter((x) => x.key !== c.key))}
                  className="rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
                  aria-label={`Remove checklist item ${c.title || i + 1}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => set("checklist", [...v.checklist, { key: newKey(), title: "" }])}
            className="mt-2 rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            + Add checklist item
          </button>
        </section>
      )}

      <Field label="Notes" htmlFor="notes" hint="Contacts, phone numbers, links. Please don't store full account, policy or card numbers." error={errors.notes}>
        <textarea
          id="notes"
          rows={4}
          className={inputCls}
          value={v.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="e.g. Agent: Sam, (312) 555-0142"
        />
      </Field>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60">
          {pending ? "Saving…" : v.id ? "Save changes" : "Create item"}
        </button>
        <Link href={v.id ? `/items/${v.id}` : "/items"} className="text-sm text-slate-600 hover:underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
