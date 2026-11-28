import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/db/database.types";

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type HatRow = Pick<Database["public"]["Tables"]["hats"]["Row"], "id" | "name" | "color" | "default_visibility" | "sort_order" | "icon" | "show_color" | "info_only">;
export type MemberRow = Pick<Database["public"]["Tables"]["profiles"]["Row"], "id" | "display_name">;

/** Hats and household members visible to the caller (RLS-scoped). */
export async function loadHousehold(supabase: Supabase): Promise<{ hats: HatRow[]; members: MemberRow[] }> {
  const [hats, members] = await Promise.all([
    supabase.from("hats").select("id, name, color, default_visibility, sort_order, icon, show_color, info_only").order("sort_order"),
    supabase.from("profiles").select("id, display_name").order("display_name"),
  ]);
  if (hats.error) throw hats.error;
  if (members.error) throw members.error;
  return { hats: hats.data, members: members.data };
}

/** One item + its prep steps, or null if missing / not visible to the caller. */
export async function loadItem(supabase: Supabase, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [item, steps, overrides, completions, goal, checkins] = await Promise.all([
    supabase.from("items").select("*").eq("id", id).maybeSingle(),
    supabase.from("prep_steps").select("*").eq("item_id", id).order("offset_days", { ascending: false }).order("sort_order"),
    supabase.from("occurrence_overrides").select("*").eq("item_id", id).order("occurrence_date"),
    supabase.from("completions").select("id, prep_step_id, occurrence_date, completed_by, completed_at, note").eq("item_id", id),
    supabase.from("goals").select("*").eq("item_id", id).maybeSingle(),
    supabase.from("goal_checkins").select("*").eq("item_id", id).order("period_start"),
  ]);
  if (item.error) throw item.error;
  if (!item.data) return null;
  if (steps.error) throw steps.error;
  if (overrides.error) throw overrides.error;
  if (completions.error) throw completions.error;
  if (goal.error) throw goal.error;
  if (checkins.error) throw checkins.error;
  return {
    item: item.data,
    prepSteps: steps.data,
    overrides: overrides.data,
    completions: completions.data,
    goal: goal.data,
    checkins: checkins.data,
  };
}
