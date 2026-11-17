"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "@/lib/auth/session";
import { completionTargetError } from "@/lib/done/target";
import { toExpandable } from "@/lib/items/describe";

export type CompletionResult = { ok: true } | { ok: false; message: string };

export interface CompletionTarget {
  itemId: string;
  /** Original occurrence date; null for backlog items. */
  occurrenceDate: string | null;
  /** Set when checking off a prep step. */
  prepStepId: string | null;
}

const MAX_NOTE = 500;

function revalidate(itemId: string) {
  revalidatePath(`/items/${itemId}`);
  revalidatePath("/items");
  revalidatePath("/calendar");
  revalidatePath("/review");
  revalidatePath("/done");
}

function dbFail(code: string | undefined, fallback: string): CompletionResult {
  console.error("completion action failed", code);
  if (code === "42501") return { ok: false, message: "You don't have permission to check this off." };
  if (code === "23503") return { ok: false, message: "That prep step doesn't belong to this item anymore." };
  return { ok: false, message: fallback };
}

/** Check off an occurrence, prep step, or backlog item as the signed-in user. Idempotent. */
export async function markDone(target: CompletionTarget, note?: string | null): Promise<CompletionResult> {
  const { supabase } = await requireUserId();
  const { itemId, occurrenceDate, prepStepId } = target;

  const [item, skips] = await Promise.all([
    supabase.from("items").select("*").eq("id", itemId).maybeSingle(),
    occurrenceDate
      ? supabase.from("occurrence_overrides").select("occurrence_date").eq("item_id", itemId).eq("action", "skip").eq("occurrence_date", occurrenceDate)
      : Promise.resolve({ data: [] as { occurrence_date: string }[], error: null }),
  ]);
  if (item.error) return dbFail(item.error.code, "Couldn't load the item.");
  if (!item.data) return { ok: false, message: "This item no longer exists or isn't shared with you." };
  if (skips.error) return dbFail(skips.error.code, "Couldn't load the item.");

  let invalid: string | null;
  try {
    invalid = completionTargetError(toExpandable(item.data), occurrenceDate, prepStepId, new Set(skips.data.map((s) => s.occurrence_date)));
  } catch {
    invalid = "This item's repeat rule couldn't be read.";
  }
  if (invalid) return { ok: false, message: invalid };

  const trimmed = note?.trim() ? note.trim().slice(0, MAX_NOTE) : null;
  const { error } = await supabase.from("completions").insert({
    item_id: itemId,
    occurrence_date: occurrenceDate,
    prep_step_id: prepStepId,
    note: trimmed,
  });
  // Already done (e.g. double click, or the other person just did it) counts as success.
  if (error && error.code !== "23505") return dbFail(error.code, "Couldn't check that off.");
  revalidate(itemId);
  return { ok: true };
}

/** Undo a check-off. */
export async function markUndone(target: CompletionTarget): Promise<CompletionResult> {
  const { supabase } = await requireUserId();
  let q = supabase.from("completions").delete().eq("item_id", target.itemId);
  q = target.prepStepId ? q.eq("prep_step_id", target.prepStepId) : q.is("prep_step_id", null);
  q = target.occurrenceDate ? q.eq("occurrence_date", target.occurrenceDate) : q.is("occurrence_date", null);
  const { error } = await q;
  if (error) return dbFail(error.code, "Couldn't undo that.");
  revalidate(target.itemId);
  return { ok: true };
}

/** Undo by completion id (done log). */
export async function deleteCompletion(id: string, itemId: string): Promise<CompletionResult> {
  const { supabase } = await requireUserId();
  const { error } = await supabase.from("completions").delete().eq("id", id);
  if (error) return dbFail(error.code, "Couldn't undo that.");
  revalidate(itemId);
  return { ok: true };
}
