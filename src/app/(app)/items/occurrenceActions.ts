"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth/session";
import { isISODate, isWallTime } from "@/lib/dates/isoDate";
import { toExpandable } from "@/lib/items/describe";
import { isOccurrenceOf, planMove } from "@/lib/occurrences";

export type OccurrenceResult = { ok: true } | { ok: false; message: string };

type Supabase = Awaited<ReturnType<typeof requireUserId>>["supabase"];

/** Loads a repeating item the caller can see and checks `occurrenceDate` is one of its occurrences. */
async function loadRepeating(supabase: Supabase, itemId: string, occurrenceDate: string) {
  if (!isISODate(occurrenceDate)) return { ok: false as const, error: "Invalid date." };
  const { data: item, error } = await supabase.from("items").select("*").eq("id", itemId).maybeSingle();
  if (error) {
    console.error("occurrence: load failed", error.code);
    return { ok: false as const, error: "Couldn't load the item." };
  }
  if (!item) return { ok: false as const, error: "This item no longer exists or isn't shared with you." };
  if (!item.rrule) return { ok: false as const, error: "Only repeating items have single dates to skip or move. Edit the item instead." };
  let valid = false;
  try {
    valid = isOccurrenceOf(toExpandable(item), occurrenceDate);
  } catch {
    return { ok: false as const, error: "This item's repeat rule couldn't be read." };
  }
  if (!valid) return { ok: false as const, error: "That date isn't part of this item's schedule anymore." };
  return { ok: true as const, item };
}

function done(itemId: string): OccurrenceResult {
  revalidatePath(`/items/${itemId}`);
  revalidatePath("/calendar");
  revalidatePath("/review");
  return { ok: true };
}

function fail(message: string, code?: string): OccurrenceResult {
  if (code) console.error("occurrence action failed", code);
  return { ok: false, message: code === "42501" ? "You don't have permission to change this item." : message };
}

/** Skip one occurrence of a repeating item ("this date only"). */
export async function skipOccurrence(itemId: string, occurrenceDate: string): Promise<OccurrenceResult> {
  const { supabase } = await requireUserId();
  const loaded = await loadRepeating(supabase, itemId, occurrenceDate);
  if (!loaded.ok) return fail(loaded.error);
  const { error } = await supabase
    .from("occurrence_overrides")
    .upsert({ item_id: itemId, occurrence_date: occurrenceDate, action: "skip", new_date: null, new_time: null }, { onConflict: "item_id,occurrence_date" });
  if (error) return fail("Couldn't skip that date.", error.code);
  return done(itemId);
}

/**
 * Move one occurrence to `newDate` and/or `newTime`. Moving it back to its original date and
 * time removes the override instead.
 */
export async function moveOccurrence(
  itemId: string,
  occurrenceDate: string,
  newDate: string,
  newTime: string | null,
): Promise<OccurrenceResult> {
  const { supabase } = await requireUserId();
  if (!isISODate(newDate)) return fail("Pick a valid new date.");
  if (newTime !== null && newTime !== "" && !isWallTime(newTime)) return fail("Pick a valid new time.");
  const loaded = await loadRepeating(supabase, itemId, occurrenceDate);
  if (!loaded.ok) return fail(loaded.error);
  const { item } = loaded;

  const plan = planMove(occurrenceDate, item.start_time, newDate, newTime || null);
  if (plan.kind === "reset") return resetOccurrence(itemId, occurrenceDate);

  const { error } = await supabase.from("occurrence_overrides").upsert(
    { item_id: itemId, occurrence_date: occurrenceDate, action: "move", new_date: plan.newDate, new_time: plan.newTime },
    { onConflict: "item_id,occurrence_date" },
  );
  if (error) return fail("Couldn't move that date.", error.code);
  return done(itemId);
}

/** Undo a skip or move: the occurrence goes back to its scheduled date and time. */
export async function resetOccurrence(itemId: string, occurrenceDate: string): Promise<OccurrenceResult> {
  const { supabase } = await requireUserId();
  if (!isISODate(occurrenceDate)) return fail("Invalid date.");
  const { error } = await supabase.from("occurrence_overrides").delete().eq("item_id", itemId).eq("occurrence_date", occurrenceDate);
  if (error) return fail("Couldn't undo that change.", error.code);
  return done(itemId);
}
