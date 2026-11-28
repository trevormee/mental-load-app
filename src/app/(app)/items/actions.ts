"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireUserId } from "@/lib/auth/session";
import { parseItemInput, toGoalRow, toItemRow, type FieldErrors, type ItemInput, type PrepStepInput } from "@/lib/items/input";

export type SaveItemState = { status: "idle" } | { status: "error"; errors: FieldErrors };

type Supabase = Awaited<ReturnType<typeof requireUserId>>["supabase"];

function dbErrorMessage(error: PostgrestError): string {
  console.error("items action failed", { code: error.code, message: error.message });
  switch (error.code) {
    case "42501":
      return "You don't have permission to make that change.";
    case "23503":
      return "That hat or person isn't part of your household.";
    case "23514":
      return "Some fields don't fit this item type. Check the dates and times.";
    default:
      return "Couldn't save. Please try again.";
  }
}

/** Makes the item's prep steps match `steps`: updates kept ids, inserts new, deletes removed. */
async function syncPrepSteps(supabase: Supabase, itemId: string, steps: PrepStepInput[]): Promise<PostgrestError | null> {
  const current = await supabase.from("prep_steps").select("id").eq("item_id", itemId);
  if (current.error) return current.error;
  const currentIds = new Set(current.data.map((s) => s.id));
  const keep = steps.filter((s) => s.id && currentIds.has(s.id));
  const add = steps.filter((s) => !s.id || !currentIds.has(s.id));
  const keepIds = new Set(keep.map((s) => s.id));
  const remove = [...currentIds].filter((id) => !keepIds.has(id));

  if (remove.length) {
    const { error } = await supabase.from("prep_steps").delete().in("id", remove);
    if (error) return error;
  }
  // sort_order = position in the editor, so same-day checklists keep the order they were entered in.
  const order = new Map(steps.map((s, i) => [s, i]));
  for (const s of keep) {
    const { error } = await supabase
      .from("prep_steps")
      .update({ title: s.title, offset_days: s.offsetDays, sort_order: order.get(s)! })
      .eq("id", s.id!);
    if (error) return error;
  }
  if (add.length) {
    const { error } = await supabase
      .from("prep_steps")
      .insert(add.map((s) => ({ item_id: itemId, title: s.title, offset_days: s.offsetDays, sort_order: order.get(s)! })));
    if (error) return error;
  }
  return null;
}

/** Goal items get a `goals` row; changing an item away from "goal" removes it (and its check-ins). */
async function syncGoal(supabase: Supabase, itemId: string, input: ItemInput): Promise<PostgrestError | null> {
  if (input.goal) {
    const { error } = await supabase.from("goals").upsert(toGoalRow(itemId, input.goal), { onConflict: "item_id" });
    return error;
  }
  const { error } = await supabase.from("goals").delete().eq("item_id", itemId);
  return error;
}

export async function saveItem(_prev: SaveItemState, formData: FormData): Promise<SaveItemState> {
  const { userId, supabase } = await requireUserId();
  const id = String(formData.get("id") ?? "") || null;

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { status: "error", errors: { form: "Something went wrong reading the form. Reload and try again." } };
  }
  const parsed = parseItemInput(raw);
  if (!parsed.success) return { status: "error", errors: parsed.errors };
  const input = parsed.data;
  const row = toItemRow(input);

  let itemId: string;
  if (id) {
    const existing = await supabase.from("items").select("id, owner_id, visibility").eq("id", id).maybeSingle();
    if (existing.error) return { status: "error", errors: { form: dbErrorMessage(existing.error) } };
    if (!existing.data) return { status: "error", errors: { form: "This item no longer exists or isn't shared with you." } };
    // Only the owner may change visibility (also enforced by a DB trigger).
    const update = existing.data.owner_id === userId ? row : { ...row, visibility: existing.data.visibility as "private" | "shared" };
    const { error } = await supabase.from("items").update(update).eq("id", id);
    if (error) return { status: "error", errors: { form: dbErrorMessage(error) } };
    itemId = id;
    const stepsError = (await syncPrepSteps(supabase, itemId, input.prepSteps)) ?? (await syncGoal(supabase, itemId, input));
    if (stepsError) {
      return { status: "error", errors: { form: `Item saved, but some details weren't: ${dbErrorMessage(stepsError)}` } };
    }
  } else {
    const inserted = await supabase.from("items").insert({ ...row, source: "manual" }).select("id").single();
    if (inserted.error) return { status: "error", errors: { form: dbErrorMessage(inserted.error) } };
    itemId = inserted.data.id;
    const stepsError = (await syncPrepSteps(supabase, itemId, input.prepSteps)) ?? (await syncGoal(supabase, itemId, input));
    if (stepsError) {
      // Roll back so a retry doesn't create a duplicate item.
      await supabase.from("items").delete().eq("id", itemId);
      return { status: "error", errors: { form: dbErrorMessage(stepsError) } };
    }
  }

  revalidatePath("/items");
  revalidatePath("/calendar");
  revalidatePath("/review");
  redirect(`/items/${itemId}`);
}

export async function setItemArchived(id: string, archived: boolean): Promise<void> {
  const { supabase } = await requireUserId();
  const { error } = await supabase.from("items").update({ status: archived ? "archived" : "active" }).eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  revalidatePath("/calendar");
  revalidatePath("/review");
}

export type DeleteItemState = { status: "idle" } | { status: "error"; message: string };

export async function deleteItem(id: string, _prev: DeleteItemState): Promise<DeleteItemState> {
  const { supabase } = await requireUserId();
  const { data, error } = await supabase.from("items").delete().eq("id", id).select("id");
  if (error) return { status: "error", message: dbErrorMessage(error) };
  if (!data.length) return { status: "error", message: "Only the person who created this item can delete it." };
  revalidatePath("/items");
  revalidatePath("/calendar");
  revalidatePath("/review");
  redirect("/items");
}
