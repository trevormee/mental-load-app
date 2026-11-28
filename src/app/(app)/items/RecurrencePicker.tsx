"use client";

import {
  MONTH_NAMES,
  WEEKDAYS,
  defaultRecurrence,
  describeRecurrence,
  weekdayName,
  type Nth,
  type Recurrence,
  type RecurrenceKind,
  type Weekday,
} from "@/lib/recurrence/presets";
import { isValidRrule } from "@/lib/occurrences";
import { inputCls } from "./ui";

const KIND_LABELS: Record<RecurrenceKind, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthlyDay: "Monthly on a date",
  monthlyWeekday: "Monthly on a weekday",
  yearly: "Yearly on a date",
  yearlyWeekday: "Yearly on a weekday (e.g. Thanksgiving)",
  custom: "Custom (RRULE)",
};

const NTH_LABELS: [Nth, string][] = [[1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [-1, "last"]];
const UNIT: Record<Exclude<RecurrenceKind, "custom">, string> = {
  daily: "day",
  weekly: "week",
  monthlyDay: "month",
  monthlyWeekday: "month",
  yearly: "year",
  yearlyWeekday: "year",
};

export function RecurrencePicker({
  value,
  onChange,
  startDate,
  today,
  allowNone,
}: {
  value: Recurrence | null;
  onChange: (r: Recurrence | null) => void;
  startDate: string;
  /** Household-local today, used as the anchor when no start date is set yet. */
  today: string;
  allowNone: boolean;
}) {
  const anchor = startDate || today;

  return (
    <div className="space-y-3">
      <select
        aria-label="Repeat"
        className={inputCls}
        value={value?.kind ?? "none"}
        onChange={(e) => {
          const k = e.target.value;
          onChange(k === "none" ? null : defaultRecurrence(k as RecurrenceKind, anchor));
        }}
      >
        {allowNone && <option value="none">Doesn&apos;t repeat</option>}
        {(Object.keys(KIND_LABELS) as RecurrenceKind[]).map((k) => (
          <option key={k} value={k}>
            {KIND_LABELS[k]}
          </option>
        ))}
      </select>

      {value && value.kind !== "custom" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Every</span>
          <input
            type="number"
            min={1}
            max={99}
            aria-label="Interval"
            className={`${inputCls} w-20`}
            value={value.interval}
            onChange={(e) => onChange({ ...value, interval: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })}
          />
          <span>{UNIT[value.kind]}{value.interval > 1 ? "s" : ""}</span>

          {value.kind === "monthlyDay" && (
            <>
              <span>on the</span>
              <select
                aria-label="Day of month"
                className={`${inputCls} w-auto`}
                value={value.day}
                onChange={(e) => onChange({ ...value, day: Number(e.target.value) })}
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
                <option value={-1}>last day</option>
              </select>
            </>
          )}

          {(value.kind === "monthlyWeekday" || value.kind === "yearlyWeekday") && (
            <>
              <span>on the</span>
              <select
                aria-label="Which week"
                className={`${inputCls} w-auto`}
                value={value.nth}
                onChange={(e) => onChange({ ...value, nth: Number(e.target.value) as Nth })}
              >
                {NTH_LABELS.map(([n, l]) => (
                  <option key={n} value={n}>
                    {l}
                  </option>
                ))}
              </select>
              <select
                aria-label="Weekday"
                className={`${inputCls} w-auto`}
                value={value.weekday}
                onChange={(e) => onChange({ ...value, weekday: e.target.value as Weekday })}
              >
                {WEEKDAYS.map((d) => (
                  <option key={d} value={d}>
                    {weekdayName(d)}
                  </option>
                ))}
              </select>
              {value.kind === "yearlyWeekday" && (
                <>
                  <span>of</span>
                  <select
                    aria-label="Month"
                    className={`${inputCls} w-auto`}
                    value={value.month}
                    onChange={(e) => onChange({ ...value, month: Number(e.target.value) })}
                  >
                    {MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </>
          )}
        </div>
      )}

      {value?.kind === "weekly" && (
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="sr-only">Days of the week</legend>
          {WEEKDAYS.map((d) => {
            const on = value.days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const days = on ? value.days.filter((x) => x !== d) : [...value.days, d];
                  if (days.length) onChange({ ...value, days });
                }}
                className={`rounded-md border px-2.5 py-1 text-sm ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {weekdayName(d, true)}
              </button>
            );
          })}
        </fieldset>
      )}

      {value?.kind === "custom" && (
        <div>
          <input
            aria-label="RRULE"
            className={`${inputCls} font-mono`}
            value={value.rrule}
            placeholder="FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1"
            onChange={(e) => onChange({ kind: "custom", rrule: e.target.value })}
          />
          <p className="mt-1 text-xs text-slate-500">
            RFC 5545 rule. Use the &ldquo;Repeat ends&rdquo; field below instead of UNTIL.
          </p>
        </div>
      )}

      {value && (value.kind !== "custom" || isValidRrule(value.rrule)) && (
        <p className="text-sm text-slate-600">{describeRecurrence(value, startDate || null)}</p>
      )}
    </div>
  );
}
