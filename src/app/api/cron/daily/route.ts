import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { loadCalendarEntries } from "@/lib/calendar/load";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { addDays, todayInTz } from "@/lib/dates/isoDate";
import { hatPrefix } from "@/lib/hats/appearance";
import { buildDailyPush } from "@/lib/push/daily";
import { pushConfigured, sendPush } from "@/lib/push/server";
import { OVERDUE_WINDOW_DAYS } from "@/lib/review/build";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Daily job (Vercel cron, SPEC §8). Today it sends the morning push; newsletter editions
 * and email digests will hang off the same job. Idempotent: each subscription records the
 * household-local date it last got the daily push.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ push: "not configured" });

  const db = createAdminClient();
  const today = todayInTz(HOUSEHOLD_TZ);
  const { data: subs, error } = await db
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, profiles!inner(household_id)")
    .or(`last_daily_on.is.null,last_daily_on.lt.${today}`);
  if (error) {
    console.error("cron: loading subscriptions failed", error.code);
    return NextResponse.json({ error: "db" }, { status: 500 });
  }

  const byUser = new Map<string, typeof subs>();
  for (const s of subs) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  const stats = { users: byUser.size, sent: 0, skipped: 0, removed: 0, failed: 0 };
  for (const [userId, userSubs] of byUser) {
    try {
      const householdId = userSubs[0]!.profiles.household_id;
      const [{ entries }, hats] = await Promise.all([
        loadCalendarEntries(db, { start: addDays(today, -OVERDUE_WINDOW_DAYS), end: today }, HOUSEHOLD_TZ, { userId, householdId }),
        db.from("hats").select("id, icon").eq("household_id", householdId),
      ]);
      const icons = new Map((hats.data ?? []).map((h) => [h.id, hatPrefix(h)]));
      const msg = buildDailyPush(entries, today, userId, (id) => icons.get(id) ?? "");

      for (const s of userSubs) {
        if (msg) {
          const res = await sendPush(s, msg);
          if (res === "gone") {
            await db.from("push_subscriptions").delete().eq("id", s.id);
            stats.removed += 1;
            continue;
          }
          if (res === "failed") {
            stats.failed += 1;
            continue; // try again on the next run
          }
          stats.sent += 1;
        } else {
          stats.skipped += 1;
        }
        await db.from("push_subscriptions").update({ last_daily_on: today }).eq("id", s.id);
      }
    } catch (err) {
      stats.failed += userSubs.length;
      console.error("cron: daily push failed for a user", (err as Error).message);
    }
  }
  return NextResponse.json({ today, push: stats });
}
