import type { Metadata } from "next";
import Link from "next/link";
import { requireUserId } from "@/lib/auth/session";
import { CALENDAR_VIEWS, filtersFromParams, type CalendarView } from "@/lib/calendar/entries";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate, todayInTz } from "@/lib/dates/isoDate";
import { goalsDueForCheckin } from "@/lib/goals/due";
import { ITEM_TYPES } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import CalendarClient from "./CalendarClient";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { userId, supabase } = await requireUserId();
  const [{ hats, members }, due] = await Promise.all([loadHousehold(supabase), goalsDueForCheckin(supabase, todayInTz(HOUSEHOLD_TZ))]);
  const params = { get: (k: string) => sp[k] ?? null };

  const view = CALENDAR_VIEWS.includes(sp.v as CalendarView) ? (sp.v as CalendarView) : null;
  const date = sp.d && isISODate(sp.d) ? sp.d : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Calendar</h1>
        <Link href="/items/new" className="hidden rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:inline-block">
          New item
        </Link>
      </div>
      {due.length > 0 && (
        <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {due.length === 1 ? `“${due[0]!.title}” needs a check-in.` : `${due.length} goals need a check-in.`}{" "}
          <Link href="/goals" className="font-medium underline">
            Check in
          </Link>
        </p>
      )}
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
