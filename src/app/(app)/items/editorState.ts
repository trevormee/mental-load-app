import type { ItemType } from "@/lib/occurrences";
import { defaultRecurrence, fromRrule, type Recurrence } from "@/lib/recurrence/presets";
import type { ItemRow, PrepStepRow } from "@/lib/items/describe";
import type { HatRow } from "@/lib/items/queries";
import type { Database } from "@/lib/db/database.types";
import type { GoalDirection, GoalPeriod } from "@/lib/goals/goals";

type GoalRow = Database["public"]["Tables"]["goals"]["Row"];

export interface PrepStepDraft {
  key: string;
  id?: string;
  title: string;
  amount: string;
  unit: "days" | "weeks" | "months";
}

/** A checklist item: a prep step with offset 0 (done on the day itself). */
export interface ChecklistDraft {
  key: string;
  id?: string;
  title: string;
}

export interface EditorValues {
  id: string | null;
  type: ItemType;
  title: string;
  notes: string;
  hatId: string;
  visibility: "private" | "shared";
  /** True once the user picks visibility explicitly; until then it follows the hat. */
  visibilityTouched: boolean;
  assignedTo: string;
  /** "hat" follows the hat's setting; "yes"/"no" overrides it (yes = info only, no check-off). */
  infoOnly: "hat" | "yes" | "no";
  startDate: string;
  multiDay: boolean;
  endDate: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
  repeat: Recurrence | null;
  rruleUntil: string;
  priority: string;
  /** Prep steps at least 1 day before. */
  prepSteps: PrepStepDraft[];
  /** Same-day steps (saved as prep steps with offset 0). */
  checklist: ChecklistDraft[];
  goalTarget: string;
  goalUnit: string;
  goalDirection: GoalDirection;
  goalPeriod: GoalPeriod;
  goalBaseline: string;
  goalYear: string;
}

let keySeq = 0;
export const newKey = () => `k${++keySeq}`;

export function draftFromOffset(id: string | undefined, title: string, offsetDays: number): PrepStepDraft {
  const weeks = offsetDays > 0 && offsetDays % 7 === 0;
  return { key: newKey(), id, title, amount: String(weeks ? offsetDays / 7 : offsetDays), unit: weeks ? "weeks" : "days" };
}

export function blankValues(opts: { type: ItemType; date: string | null; hats: HatRow[]; hatId?: string | null }): EditorValues {
  const hat = opts.hats.find((h) => h.id === opts.hatId) ?? opts.hats[0];
  return {
    id: null,
    type: opts.type,
    title: "",
    notes: "",
    hatId: hat?.id ?? "",
    visibility: (hat?.default_visibility as "private" | "shared") ?? "private",
    visibilityTouched: false,
    assignedTo: "",
    infoOnly: "hat",
    startDate: opts.date ?? "",
    multiDay: false,
    endDate: "",
    allDay: true,
    startTime: "",
    endTime: "",
    // Same default the editor applies when switching to Recurring.
    repeat: opts.type === "recurring" && opts.date ? defaultRecurrence("monthlyDay", opts.date) : null,
    rruleUntil: "",
    priority: "",
    prepSteps: [],
    checklist: [],
    goalTarget: "",
    goalUnit: "",
    goalDirection: "decrease",
    goalPeriod: "monthly",
    goalBaseline: "",
    goalYear: "",
  };
}

export function valuesFromRow(item: ItemRow, steps: PrepStepRow[], goal: GoalRow | null = null): EditorValues {
  return {
    id: item.id,
    type: item.type as ItemType,
    title: item.title,
    notes: item.notes ?? "",
    hatId: item.hat_id,
    visibility: item.visibility as "private" | "shared",
    visibilityTouched: true,
    assignedTo: item.assigned_to ?? "",
    infoOnly: item.info_only === null ? "hat" : item.info_only ? "yes" : "no",
    startDate: item.start_date ?? "",
    multiDay: item.end_date !== null,
    endDate: item.end_date ?? "",
    allDay: item.start_time === null,
    startTime: item.start_time?.slice(0, 5) ?? "",
    endTime: item.end_time?.slice(0, 5) ?? "",
    repeat: item.rrule ? fromRrule(item.rrule) : null,
    rruleUntil: item.rrule_until ?? "",
    priority: item.priority?.toString() ?? "",
    prepSteps: steps.filter((s) => s.offset_days > 0).map((s) => draftFromOffset(s.id, s.title, s.offset_days)),
    checklist: steps.filter((s) => s.offset_days === 0).map((s) => ({ key: newKey(), id: s.id, title: s.title })),
    goalTarget: goal ? String(goal.target_value) : "",
    goalUnit: goal?.unit ?? "",
    goalDirection: (goal?.direction as GoalDirection) ?? "decrease",
    goalPeriod: (goal?.period as GoalPeriod) ?? "monthly",
    goalBaseline: goal?.baseline_value != null ? String(goal.baseline_value) : "",
    goalYear: goal?.year != null ? String(goal.year) : "",
  };
}
