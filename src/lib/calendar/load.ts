import type { createClient } from "@/lib/supabase/server";
import { addDays, type ISODate } from "@/lib/dates/isoDate";
import { toExpandable, toPrepStep } from "@/lib/items/describe";
import { DATED_TYPES, MAX_PREP_OFFSET_DAYS } from "@/lib/items/input";
import { expandAll, type DateRange, type ItemType, type OccurrenceOverride } from "@/lib/occurrences";
import { buildEntries, type CalendarEntry, type EntryItemInfo } from "./entries";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Calendar entries visible to the caller (RLS-scoped) for an inclusive date range.
 * Items whose rules can't be parsed are skipped and reported in `brokenItemIds`.
 */
export async function loadCalendarEntries(
  supabase: Supabase,
  range: DateRange,
  tz: string,
): Promise<{ entries: CalendarEntry[]; brokenItemIds: string[] }> {
  // Any item starting after range.end + max prep offset can't contribute to this range.
  const { data: items, error } = await supabase
    .from("items")
    .select("*")
    .eq("status", "active")
    .in("type", DATED_TYPES as ItemType[])
    .lte("start_date", addDays(range.end, MAX_PREP_OFFSET_DAYS));
  if (error) throw error;
  if (items.length === 0) return { entries: [], brokenItemIds: [] };

  const ids = items.map((i) => i.id);
  const [steps, overrides] = await Promise.all([
    supabase.from("prep_steps").select("*").in("item_id", ids),
    supabase.from("occurrence_overrides").select("*").in("item_id", ids),
  ]);
  if (steps.error) throw steps.error;
  if (overrides.error) throw overrides.error;

  const infos = new Map<string, EntryItemInfo>(
    items.map((i) => [
      i.id,
      {
        id: i.id,
        title: i.title,
        type: i.type as ItemType,
        hatId: i.hat_id,
        ownerId: i.owner_id,
        assignedTo: i.assigned_to,
        visibility: i.visibility as "private" | "shared",
      },
    ]),
  );
  const ovr: OccurrenceOverride[] = overrides.data.map((o) => ({
    itemId: o.item_id,
    occurrenceDate: o.occurrence_date as ISODate,
    action: o.action as "skip" | "move",
    newDate: o.new_date,
    newTime: o.new_time,
  }));

  const brokenItemIds: string[] = [];
  const { occurrences, prep } = expandAll(items.map(toExpandable), ovr, steps.data.map(toPrepStep), range, tz, (id) => brokenItemIds.push(id));
  return { entries: buildEntries(occurrences, prep, infos), brokenItemIds };
}
