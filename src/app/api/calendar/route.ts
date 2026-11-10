import { NextResponse, type NextRequest } from "next/server";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { diffDays, isISODate } from "@/lib/dates/isoDate";
import { loadCalendarEntries } from "@/lib/calendar/load";
import { createClient } from "@/lib/supabase/server";

const MAX_RANGE_DAYS = 100;

/** GET /api/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD (inclusive) → calendar entries for the signed-in user. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const start = request.nextUrl.searchParams.get("start") ?? "";
  const end = request.nextUrl.searchParams.get("end") ?? "";
  if (!isISODate(start) || !isISODate(end) || end < start || diffDays(start, end) > MAX_RANGE_DAYS) {
    return NextResponse.json({ error: "invalid range" }, { status: 400 });
  }

  try {
    const result = await loadCalendarEntries(supabase, { start, end }, HOUSEHOLD_TZ);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("calendar load failed", err);
    return NextResponse.json({ error: "load failed" }, { status: 500 });
  }
}
