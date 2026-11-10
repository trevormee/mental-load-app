import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { todayInTz } from "@/lib/dates/isoDate";
import { loadHousehold, loadItem } from "@/lib/items/queries";
import { valuesFromRow } from "../../editorState";
import { ItemEditor } from "../../ItemEditor";

export const metadata: Metadata = { title: "Edit item · Mental Load" };

export default async function EditItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ schedule?: string }>;
}) {
  const { id } = await params;
  const { schedule } = await searchParams;
  const { userId, supabase } = await requireUserId();
  const [loaded, { hats, members }] = await Promise.all([loadItem(supabase, id), loadHousehold(supabase)]);
  if (!loaded) notFound();

  const today = todayInTz(HOUSEHOLD_TZ);
  const initial = valuesFromRow(loaded.item, loaded.prepSteps, loaded.goal);
  // "Schedule" a backlog item: turn it into a dated event or deadline.
  const scheduling = initial.type === "backlog" && (schedule === "event" || schedule === "deadline");
  if (scheduling) {
    initial.type = schedule;
    initial.startDate = today;
    initial.priority = "";
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-semibold">{scheduling ? `Schedule “${loaded.item.title}”` : "Edit item"}</h1>
      <ItemEditor
        initial={initial}
        hats={hats}
        members={members}
        canChangeVisibility={loaded.item.owner_id === userId}
        today={today}
        tz={HOUSEHOLD_TZ}
      />
    </div>
  );
}
