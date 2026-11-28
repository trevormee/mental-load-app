import type { Metadata } from "next";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate, isWallTime, normalizeTime, todayInTz } from "@/lib/dates/isoDate";
import { ITEM_TYPES } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import type { ItemType } from "@/lib/occurrences";
import { blankValues } from "../editorState";
import { ItemEditor } from "../ItemEditor";

export const metadata: Metadata = { title: "New item" };

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; date?: string; time?: string; hat?: string }>;
}) {
  const { userId, supabase } = await requireUserId();
  const sp = await searchParams;
  const [{ hats, members }, { data: profile }] = await Promise.all([
    loadHousehold(supabase),
    supabase.from("profiles").select("default_item_type, default_hat_id").eq("id", userId).single(),
  ]);
  const today = todayInTz(HOUSEHOLD_TZ);
  const isType = (t: unknown): t is ItemType => ITEM_TYPES.includes(t as ItemType);
  // A type/hat in the link (e.g. "New goal") wins over the defaults from Settings.
  const type: ItemType = isType(sp.type) ? sp.type : isType(profile?.default_item_type) ? profile.default_item_type : "event";
  const date = sp.date && isISODate(sp.date) ? sp.date : type === "goal" || type === "backlog" ? null : today;
  const initial = blankValues({ type, date, hats, hatId: sp.hat ?? profile?.default_hat_id });
  // From clicking a time slot on the calendar: start a timed, one-hour event (or recurring, if that's the default).
  if (sp.time && isWallTime(sp.time) && (type === "event" || type === "recurring")) {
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
