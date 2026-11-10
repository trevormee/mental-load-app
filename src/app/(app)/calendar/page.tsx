import type { Metadata } from "next";
import Link from "next/link";
import { requireUserId } from "@/lib/auth/session";
import { CALENDAR_VIEWS, filtersFromParams, type CalendarView } from "@/lib/calendar/entries";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate } from "@/lib/dates/isoDate";
import { ITEM_TYPES } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import CalendarClient from "./CalendarClient";

export const metadata: Metadata = { title: "Calendar · Mental Load" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { userId, supabase } = await requireUserId();
  const { hats, members } = await loadHousehold(supabase);
  const params = { get: (k: string) => sp[k] ?? null };

  const view = CALENDAR_VIEWS.includes(sp.v as CalendarView) ? (sp.v as CalendarView) : null;
  const date = sp.d && isISODate(sp.d) ? sp.d : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Calendar</h1>
        <Link href="/items/new" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          New item
        </Link>
      </div>
      <CalendarClient
        hats={hats}
        members={members}
        me={userId}
        tz={HOUSEHOLD_TZ}
        initialView={view}
        initialDate={date}
        initialFilters={filtersFromParams(params, ITEM_TYPES)}
      />
    </div>
  );
}
