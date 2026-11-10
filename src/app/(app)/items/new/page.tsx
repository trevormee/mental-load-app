import type { Metadata } from "next";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate, isWallTime, normalizeTime, todayInTz } from "@/lib/dates/isoDate";
import { ITEM_TYPES } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import type { ItemType } from "@/lib/occurrences";
import { blankValues } from "../editorState";
import { ItemEditor } from "../ItemEditor";

export const metadata: Metadata = { title: "New item · Mental Load" };

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; date?: string; time?: string; hat?: string }>;
}) {
  const { supabase } = await requireUserId();
  const sp = await searchParams;
  const { hats, members } = await loadHousehold(supabase);
  const today = todayInTz(HOUSEHOLD_TZ);
  const type: ItemType = ITEM_TYPES.includes(sp.type as ItemType) ? (sp.type as ItemType) : "event";
  const date = sp.date && isISODate(sp.date) ? sp.date : type === "goal" || type === "backlog" ? null : today;
  const initial = blankValues({ type, date, hats, hatId: sp.hat });
  // From clicking a time slot on the calendar: start a timed, one-hour event.
  if (sp.time && isWallTime(sp.time) && type === "event") {
    const start = normalizeTime(sp.time);
    const [h, m] = start.split(":").map(Number) as [number, number];
    initial.allDay = false;
    initial.startTime = start;
    initial.endTime = h < 23 ? `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}` : "";
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-semibold">New item</h1>
      <ItemEditor
        initial={initial}
        hats={hats}
        members={members}
        canChangeVisibility
        today={today}
        tz={HOUSEHOLD_TZ}
      />
    </div>
  );
}
