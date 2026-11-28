import type { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates/isoDate";
import { toExpandable, toOverride, toPrepStep } from "@/lib/items/describe";
import { DATED_TYPES, MAX_PREP_OFFSET_DAYS } from "@/lib/items/input";
import { expandAll, type DateRange, type ItemType } from "@/lib/occurrences";
import { completionKey } from "@/lib/done/doneLog";
import { effectiveInfoOnly } from "@/lib/hats/infoOnly";
import { buildEntries, type CalendarEntry, type EntryItemInfo } from "./entries";

type Supabase = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

/**
 * Required with the service-role client (cron), which bypasses RLS: applies the same
 * rule as `items_select` (own items + shared items in the household).
 */
export interface LoadScope {
  userId: string;
  householdId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Calendar entries visible to the caller (RLS-scoped) for an inclusive date range.
 * Items whose rules can't be parsed are skipped and reported in `brokenItemIds`.
 */
export async function loadCalendarEntries(
  supabase: Supabase,
  range: DateRange,
  tz: string,
  scope?: LoadScope,
): Promise<{ entries: CalendarEntry[]; brokenItemIds: string[] }> {
  // Any item starting after range.end + max prep offset can't contribute to this range.
  let query = supabase
    .from("items")
    .select("*")
    .eq("status", "active")
    .in("type", DATED_TYPES as ItemType[])
    .lte("start_date", addDays(range.end, MAX_PREP_OFFSET_DAYS));
  if (scope) {
    if (!UUID.test(scope.userId) || !UUID.test(scope.householdId)) throw new Error("Invalid load scope");
    query = query
      .eq("household_id", scope.householdId)
      .or(`owner_id.eq.${scope.userId},visibility.eq.shared`);
  }
  const { data: items, error } = await query;
  if (error) throw error;
  if (items.length === 0) return { entries: [], brokenItemIds: [] };

  const ids = items.map((i) => i.id);
  // Completions are keyed by the *original* occurrence date; a prep step's key can be up to
  // MAX_PREP_OFFSET_DAYS after the range, and a moved occurrence's key can lie outside it.
  const [steps, overrides, completions, hats] = await Promise.all([
    supabase.from("prep_steps").select("*").in("item_id", ids).order("sort_order"),
    supabase.from("occurrence_overrides").select("*").in("item_id", ids),
    supabase
      .from("completions")
      .select("item_id, prep_step_id, occurrence_date, completed_by")
      .in("item_id", ids)
      .gte("occurrence_date", addDays(range.start, -366))
      .lte("occurrence_date", addDays(range.end, MAX_PREP_OFFSET_DAYS + 1)),
    scope ? supabase.from("hats").select("id, info_only").eq("household_id", scope.householdId) : supabase.from("hats").select("id, info_only"),
  ]);
  if (hats.error) throw hats.error;
  const hatInfoOnly = new Map(hats.data.map((h) => [h.id, h.info_only]));
  if (steps.error) throw steps.error;
  if (overrides.error) throw overrides.error;
  if (completions.error) throw completions.error;
  const done = new Map(completions.data.map((c) => [completionKey(c.item_id, c.prep_step_id, c.occurrence_date), c.completed_by]));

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
        repeats: i.rrule !== null,
        infoOnly: effectiveInfoOnly(i.info_only, hatInfoOnly.get(i.hat_id)),
      },
    ]),
  );
  const ovr = overrides.data.map(toOverride);

  const brokenItemIds: string[] = [];
  const { occurrences, prep } = expandAll(items.map(toExpandable), ovr, steps.data.map(toPrepStep), range, tz, (id) => brokenItemIds.push(id));
  return { entries: buildEntries(occurrences, prep, infos, done), brokenItemIds };
}
