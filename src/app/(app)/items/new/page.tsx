import type { Metadata } from "next";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { isISODate, todayInTz } from "@/lib/dates/isoDate";
import { ITEM_TYPES } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import type { ItemType } from "@/lib/occurrences";
import { blankValues } from "../editorState";
import { ItemEditor } from "../ItemEditor";

export const metadata: Metadata = { title: "New item · Mental Load" };

export default async function NewItemPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; date?: string; hat?: string }>;
}) {
  const { supabase } = await requireUserId();
  const sp = await searchParams;
  const { hats, members } = await loadHousehold(supabase);
  const today = todayInTz(HOUSEHOLD_TZ);
  const type: ItemType = ITEM_TYPES.includes(sp.type as ItemType) ? (sp.type as ItemType) : "event";
  const date = sp.date && isISODate(sp.date) ? sp.date : type === "goal" || type === "backlog" ? null : today;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-semibold">New item</h1>
      <ItemEditor
        initial={blankValues({ type, date, hats, hatId: sp.hat })}
        hats={hats}
        members={members}
        canChangeVisibility
        today={today}
        tz={HOUSEHOLD_TZ}
      />
    </div>
  );
}
