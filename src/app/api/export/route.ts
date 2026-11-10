import { NextResponse } from "next/server";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { todayInTz } from "@/lib/dates/isoDate";
import { buildExport } from "@/lib/export/exportData";
import { createClient } from "@/lib/supabase/server";

/** GET /api/export → a JSON file of everything the signed-in user can see (RLS-scoped). */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const file = await buildExport(supabase, userId);
    return new NextResponse(JSON.stringify(file, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mental-load-export-${todayInTz(HOUSEHOLD_TZ)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("export failed", err);
    return NextResponse.json({ error: "export failed" }, { status: 500 });
  }
}
