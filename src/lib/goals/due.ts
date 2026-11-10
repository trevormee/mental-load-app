import type { createClient } from "@/lib/supabase/server";
import { GOAL_PERIODS, checkinDue, type GoalPeriod } from "./goals";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Active goals (visible to the caller) still missing a reading for the current period. */
export async function goalsDueForCheckin(supabase: Supabase, today: string): Promise<{ id: string; title: string }[]> {
  const items = await supabase.from("items").select("id, title").eq("type", "goal").eq("status", "active");
  if (items.error) throw items.error;
  if (items.data.length === 0) return [];
  const ids = items.data.map((i) => i.id);
  const [goals, checkins] = await Promise.all([
    supabase.from("goals").select("item_id, period").in("item_id", ids),
    supabase.from("goal_checkins").select("item_id, period_start").in("item_id", ids).gte("period_start", `${Number(today.slice(0, 4)) - 1}-01-01`),
  ]);
  if (goals.error) throw goals.error;
  if (checkins.error) throw checkins.error;
  const period = new Map(goals.data.map((g) => [g.item_id, g.period as GoalPeriod]));
  return items.data.filter((i) => {
    const p = period.get(i.id);
    if (!p || !GOAL_PERIODS.includes(p)) return false;
    const mine = checkins.data.filter((c) => c.item_id === i.id).map((c) => ({ periodStart: c.period_start, value: 0 }));
    return checkinDue({ period: p }, mine, today);
  });
}
