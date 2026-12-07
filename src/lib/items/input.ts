/**
 * Item editor input: parsing, per-type normalization and validation. Shared by the editor
 * (client, for instant feedback) and the server actions (the source of truth).
 * Mirrors the CHECK constraints in the init migration so users get friendly messages.
 */
import { z } from "zod";
import { isISODate, isWallTime, normalizeTime, type ISODate, type WallTime } from "@/lib/dates/isoDate";
import { isValidRrule } from "@/lib/occurrences";
import type { ItemType } from "@/lib/occurrences";
import { GOAL_DIRECTIONS, GOAL_PERIODS, type GoalDirection, type GoalPeriod } from "@/lib/goals/goals";

export const ITEM_TYPES = ["event", "recurring", "deadline", "goal", "backlog"] as const satisfies readonly ItemType[];
export const DATED_TYPES: readonly ItemType[] = ["event", "recurring", "deadline"];

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  event: "Event",
  recurring: "Recurring",
  deadline: "Deadline",
  goal: "Goal",
  backlog: "Backlog",
};

export const MAX_PREP_OFFSET_DAYS = 730;

const nullableString = z
  .string()
  .nullish()
  .transform((s) => (s == null || s.trim() === "" ? null : s.trim()));

const prepStepSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Each prep step and checklist item needs a title").max(200),
  offsetDays: z.number().int().min(0, "Can't be after the date").max(MAX_PREP_OFFSET_DAYS, "At most 2 years before"),
});

const num = (msg: string) => z.number({ error: msg }).refine(Number.isFinite, msg);

const goalSchema = z.object({
  targetValue: num("Enter a target number").refine((n) => n > 0, "Target must be more than 0"),
  unit: z.string().trim().min(1, "Enter a unit, e.g. lbs or $").max(20, "Keep the unit short"),
  direction: z.enum(GOAL_DIRECTIONS),
  period: z.enum(GOAL_PERIODS),
  baselineValue: num("Enter a number").nullish(),
  year: z.number().int().min(2000, "Enter a 4-digit year").max(2100, "Enter a 4-digit year").nullish(),
});

const rawSchema = z.object({
  type: z.enum(ITEM_TYPES),
  title: z.string().trim().min(1, "Title is required").max(200, "Keep the title under 200 characters"),
  notes: z.string().max(10_000, "Notes are too long").nullish(),
  hatId: z.uuid("Pick a hat"),
  visibility: z.enum(["private", "shared"]),
  assignedTo: z.uuid().nullish(),
  infoOnly: z.boolean().nullish(),
  startDate: nullableString,
  endDate: nullableString,
  startTime: nullableString,
  endTime: nullableString,
  rrule: nullableString,
  rruleUntil: nullableString,
  priority: z.number().int().min(0).max(1000).nullish(),
  prepSteps: z.array(prepStepSchema).max(40, "At most 40 prep steps and checklist items").default([]),
  goal: goalSchema.nullish(),
});

export interface GoalInput {
  targetValue: number;
  unit: string;
  direction: GoalDirection;
  period: GoalPeriod;
  baselineValue: number | null;
  year: number | null;
}

export type PrepStepInput = z.infer<typeof prepStepSchema>;

export interface ItemInput {
  type: ItemType;
  title: string;
  notes: string | null;
  hatId: string;
  visibility: "private" | "shared";
  assignedTo: string | null;
  /** null = follow the hat; true = informational (no check-off); false = always needs check-off. */
  infoOnly: boolean | null;
  startDate: ISODate | null;
  endDate: ISODate | null;
  startTime: WallTime | null;
  endTime: WallTime | null;
  rrule: string | null;
  rruleUntil: ISODate | null;
  priority: number | null;
  prepSteps: PrepStepInput[];
  /** Goal details; only for type "goal". */
  goal: GoalInput | null;
}

export type FieldErrors = Partial<Record<keyof ItemInput | "form", string>>;
export type ParseResult = { success: true; data: ItemInput } | { success: false; errors: FieldErrors };

export function parseItemInput(raw: unknown): ParseResult {
  const parsed = rawSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = (issue.path[0] as keyof ItemInput | undefined) ?? "form";
      errors[key] ??= issue.message;
    }
    return { success: false, errors };
  }
  const r = parsed.data;
  const errors: FieldErrors = {};
  const dated = DATED_TYPES.includes(r.type);

  // ── Normalize: drop fields the type doesn't use ─────────────────────────────
  const v: ItemInput = {
    type: r.type,
    title: r.title,
    notes: r.notes?.trim() ? r.notes.replace(/\r\n/g, "\n").trimEnd() : null,
    hatId: r.hatId,
    visibility: r.visibility,
    assignedTo: r.assignedTo ?? null,
    infoOnly: dated ? (r.infoOnly ?? null) : null,
    startDate: dated ? r.startDate : null,
    endDate: r.type === "event" || r.type === "recurring" ? r.endDate : null,
    startTime: r.type === "event" || r.type === "recurring" ? r.startTime : null,
    endTime: r.type === "event" || r.type === "recurring" ? r.endTime : null,
    rrule: r.type === "recurring" || r.type === "deadline" ? r.rrule : null,
    rruleUntil: null,
    priority: r.type === "backlog" ? (r.priority ?? null) : null,
    prepSteps: dated ? r.prepSteps : [],
    goal:
      r.type === "goal" && r.goal
        ? { ...r.goal, baselineValue: r.goal.baselineValue ?? null, year: r.goal.year ?? null }
        : null,
  };
  if (r.type === "goal" && !r.goal) errors.goal = "Set a target for this goal";
  v.rruleUntil = v.rrule ? r.rruleUntil : null;
  if (v.startTime === null) v.endTime = null;
  if (v.endDate !== null && v.endDate === v.startDate) v.endDate = null;

  // ── Validate ───────────────────────────────────────────────────────────────
  for (const k of ["startDate", "endDate", "rruleUntil"] as const) {
    const d = v[k];
    if (d !== null && !isISODate(d)) errors[k] = "Enter a valid date";
  }
  for (const k of ["startTime", "endTime"] as const) {
    const t = v[k];
    if (t !== null) {
      if (!isWallTime(t)) errors[k] = "Enter a valid time";
      else v[k] = normalizeTime(t);
    }
  }
  if (dated && v.startDate === null) {
    errors.startDate = v.type === "deadline" ? "Pick a due date" : "Pick a date";
  }
  if (v.type === "recurring" && v.rrule === null) errors.rrule = "Choose how it repeats";
  if (v.rrule !== null && !isValidRrule(v.rrule)) errors.rrule = "That repeat rule isn't valid";

  if (!errors.startDate && !errors.endDate && v.startDate && v.endDate && v.endDate < v.startDate) {
    errors.endDate = "End date can't be before the start date";
  }
  if (!errors.startDate && !errors.rruleUntil && v.startDate && v.rruleUntil && v.rruleUntil < v.startDate) {
    errors.rruleUntil = "Repeat end can't be before the start date";
  }
  if (!errors.startTime && !errors.endTime && v.startTime && v.endTime && v.endDate === null && v.endTime <= v.startTime) {
    errors.endTime = "End time must be after the start time";
  }

  return Object.keys(errors).length ? { success: false, errors } : { success: true, data: v };
}

/** Columns for `items` insert/update (snake_case). Owner/household come from DB defaults. */
/** Columns for the `goals` row of a goal item. */
export function toGoalRow(itemId: string, g: GoalInput) {
  return {
    item_id: itemId,
    target_value: g.targetValue,
    unit: g.unit,
    direction: g.direction,
    period: g.period,
    baseline_value: g.baselineValue,
    year: g.year,
  };
}

export function toItemRow(v: ItemInput) {
  return {
    type: v.type,
    title: v.title,
    notes: v.notes,
    hat_id: v.hatId,
    visibility: v.visibility,
    assigned_to: v.assignedTo,
    info_only: v.infoOnly,
    start_date: v.startDate,
    end_date: v.endDate,
    start_time: v.startTime,
    end_time: v.endTime,
    rrule: v.rrule,
    rrule_until: v.rruleUntil,
    priority: v.priority,
  };
}
