import type { Metadata } from "next";
import Link from "next/link";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { todayInTz } from "@/lib/dates/isoDate";
import { loadHousehold } from "@/lib/items/queries";
import { GoalCard } from "./GoalCard";

export const metadata: Metadata = { title: "Goals · Mental Load" };

export default async function GoalsPage() {
  const { supabase } = await requireUserId();
  const today = todayInTz(HOUSEHOLD_TZ);
  const [{ hats }, items] = await Promise.all([
    loadHousehold(supabase),
    supabase.from("items").select("id, title, hat_id").eq("type", "goal").eq("status", "active").order("created_at"),
  ]);
  if (items.error) throw items.error;
  const ids = items.data.map((i) => i.id);
  const [goals, checkins] = ids.length
    ? await Promise.all([
        supabase.from("goals").select("*").in("item_id", ids),
        supabase.from("goal_checkins").select("*").in("item_id", ids).order("period_start"),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (goals.error) throw goals.error;
  if (checkins.error) throw checkins.error;

  const goalById = new Map(goals.data.map((g) => [g.item_id, g]));
  const hatById = new Map(hats.map((h) => [h.id, h]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Goals</h1>
          <p className="text-sm text-slate-600">Record a reading each period; progress is the change between readings.</p>
        </div>
        <Link href="/items/new?type=goal" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          New goal
        </Link>
      </div>

      {items.data.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600">
          No goals yet.{" "}
          <Link href="/items/new?type=goal" className="text-blue-700 underline">
            Add one
          </Link>
          , like &ldquo;Lose 4 lbs a month&rdquo; or &ldquo;Save $500 a month&rdquo;.
        </p>
      )}

      {items.data.map((item) => {
        const goalRow = goalById.get(item.id);
        const hat = hatById.get(item.hat_id);
        if (!goalRow) {
          return (
            <article key={item.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-lg font-semibold">{item.title}</h2>
              <p className="mt-1 text-sm text-slate-600">
                No target set yet.{" "}
                <Link href={`/items/${item.id}/edit`} className="text-blue-700 underline">
                  Set a target
                </Link>
              </p>
            </article>
          );
        }
        return (
          <GoalCard
            key={item.id}
            item={item}
            hat={hat}
            goalRow={goalRow}
            checkins={checkins.data.filter((c) => c.item_id === item.id)}
            today={today}
          />
        );
      })}
    </div>
  );
}
