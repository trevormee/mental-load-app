"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate, todayInTz } from "@/lib/dates/isoDate";
import { GOAL_PERIODS, periodStart, type GoalPeriod } from "@/lib/goals/goals";

export type CheckinResult = { ok: true } | { ok: false; message: string };

function fail(code: string | undefined, message: string): CheckinResult {
  if (code) console.error("checkin action failed", code);
  return { ok: false, message: code === "42501" ? "You don't have permission to update this goal." : message };
}

function revalidate(itemId: string) {
  revalidatePath("/goals");
  revalidatePath(`/items/${itemId}`);
}

/** Record (or replace) the reading for one period of a goal. */
export async function saveCheckin(itemId: string, period: string, value: number, note: string | null): Promise<CheckinResult> {
  const { supabase } = await requireUserId();
  if (!isISODate(period)) return fail(undefined, "Pick a period.");
  if (typeof value !== "number" || !Number.isFinite(value)) return fail(undefined, "Enter a number.");

  const { data: goal, error } = await supabase.from("goals").select("period").eq("item_id", itemId).maybeSingle();
  if (error) return fail(error.code, "Couldn't load the goal.");
  if (!goal) return fail(undefined, "This goal no longer exists or isn't shared with you.");
  const gp = goal.period as GoalPeriod;
  if (!GOAL_PERIODS.includes(gp)) return fail(undefined, "This goal's period is invalid.");
  if (periodStart(period, gp) !== period) return fail(undefined, "That isn't the start of a period.");
  if (period > periodStart(todayInTz(HOUSEHOLD_TZ), gp)) return fail(undefined, "You can't check in for a future period.");

  const trimmed = note?.trim() ? note.trim().slice(0, 500) : null;
  const { error: upErr } = await supabase
    .from("goal_checkins")
    .upsert({ item_id: itemId, period_start: period, value, note: trimmed }, { onConflict: "item_id,period_start" });
  if (upErr) return fail(upErr.code, "Couldn't save the check-in.");
  revalidate(itemId);
  return { ok: true };
}

export async function deleteCheckin(id: string, itemId: string): Promise<CheckinResult> {
  const { supabase } = await requireUserId();
  const { error } = await supabase.from("goal_checkins").delete().eq("id", id);
  if (error) return fail(error.code, "Couldn't delete the check-in.");
  revalidate(itemId);
  return { ok: true };
}
