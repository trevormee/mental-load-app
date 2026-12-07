import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HatChip } from "@/components/HatChip";
import { Linkified } from "@/components/Linkified";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { addDays, formatISODate, formatWallTime, todayInTz } from "@/lib/dates/isoDate";
import { describeOffset, describeWhen, toExpandable, toOverride, toPrepStep } from "@/lib/items/describe";
import { ITEM_TYPE_LABELS, MAX_PREP_OFFSET_DAYS } from "@/lib/items/input";
import { loadHousehold, loadItem } from "@/lib/items/queries";
import { expandItem, expandPrepSteps, type ItemType } from "@/lib/occurrences";
import { ArchiveButton, DeleteButton } from "./ItemActions";
import { completionKey } from "@/lib/done/doneLog";
import { effectiveInfoOnly } from "@/lib/hats/infoOnly";
import { GoalCard } from "../../goals/GoalCard";
import { ItemDoneToggle, ItemOccurrenceControls, UndoSkipButton } from "./ItemOccurrenceControls";

export const metadata: Metadata = { title: "Item" };

const linkBtn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId, supabase } = await requireUserId();
  const [loaded, { hats, members }] = await Promise.all([loadItem(supabase, id), loadHousehold(supabase)]);
  if (!loaded) notFound();
  const { item, prepSteps, overrides, completions, goal, checkins } = loaded;

  const hat = hats.find((h) => h.id === item.hat_id);
  const infoOnly = effectiveInfoOnly(item.info_only, hat?.info_only);
  const owner = members.find((m) => m.id === item.owner_id);
  const assignee = members.find((m) => m.id === item.assigned_to);
  const isOwner = item.owner_id === userId;
  const archived = item.status === "archived";
  const today = todayInTz(HOUSEHOLD_TZ);
  const doneBy = new Map(completions.map((c) => [completionKey(item.id, c.prep_step_id, c.occurrence_date), c.completed_by]));
  const nameOf = (uid: string | undefined) => (uid === undefined ? null : uid === userId ? "you" : (members.find((m) => m.id === uid)?.display_name ?? null));
  const doneInfo = (prepStepId: string | null, occurrenceDate: string | null) => {
    const own = doneBy.get(completionKey(item.id, prepStepId, occurrenceDate));
    // A prep step / checklist item counts as done once its occurrence is done.
    const parent = prepStepId !== null ? doneBy.get(completionKey(item.id, null, occurrenceDate)) : undefined;
    const by = own ?? parent;
    return { done: by !== undefined, doneByName: nameOf(by), doneWithParent: own === undefined && parent !== undefined };
  };
  const prepOnly = prepSteps.filter((s) => s.offset_days > 0);
  const checklistSteps = prepSteps.filter((s) => s.offset_days === 0);

  // Upcoming occurrences (computed, never stored) with each one's prep-step dates.
  const exp = toExpandable({ ...item, status: "active" });
  const steps = prepSteps.map(toPrepStep);
  const ovr = overrides.map(toOverride);
  const repeats = item.rrule !== null;
  const skipped = overrides.filter((o) => o.action === "skip" && o.occurrence_date >= today);
  type Row = { date: string; endDate: string; occurrenceDate: string; startTime: string | null; moved: boolean; prep: { prepStepId: string; title: string; date: string; offsetDays: number }[] };
  let upcoming: Row[] = [];
  let recent: Row[] = [];
  let scheduleError = false;
  try {
    const occ = expandItem(exp, ovr, { start: today, end: addDays(today, 3 * 366) }, HOUSEHOLD_TZ).slice(0, 5);
    const last = occ.at(-1);
    const prep = last ? expandPrepSteps(exp, steps, ovr, { start: addDays(today, -MAX_PREP_OFFSET_DAYS), end: last.date }, HOUSEHOLD_TZ) : [];
    upcoming = occ.map((o) => ({
      ...o,
      prep: prep
        .filter((p) => p.occurrenceDate === o.occurrenceDate)
        .map((p) => ({ prepStepId: p.prepStepId, title: p.title, date: p.date, offsetDays: p.offsetDays })),
    }));
    // The last 30 days, newest first, so missed dates can still be checked off.
    recent = expandItem(exp, ovr, { start: addDays(today, -30), end: addDays(today, -1) }, HOUSEHOLD_TZ)
      .reverse()
      .map((o) => ({ ...o, prep: [] }));
  } catch {
    scheduleError = true;
  }

  const type = item.type as ItemType;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/items" className="text-sm text-slate-600 hover:underline">
          ← Items
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {hat && <HatChip name={hat.name} hat={hat} />}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{ITEM_TYPE_LABELS[type]}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{item.visibility === "shared" ? "Shared" : "Private"}</span>
          {infoOnly && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">Info only</span>}
          {archived && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Archived</span>}
        </div>
        <h1 className="mt-2 text-2xl font-semibold break-words">{item.title}</h1>
        <p className="mt-1 text-slate-600">{describeWhen(item)}</p>
        {(!isOwner || assignee) && (
          <p className="mt-1 text-sm text-slate-500">
            {!isOwner && owner && <>Added by {owner.display_name}. </>}
            {assignee && <>Assigned to {assignee.display_name}.</>}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`/items/${item.id}/edit`} className={linkBtn}>
          Edit
        </Link>
        {type === "backlog" && (
          <>
            <Link href={`/items/${item.id}/edit?schedule=event`} className={linkBtn}>
              Schedule as event
            </Link>
            <Link href={`/items/${item.id}/edit?schedule=deadline`} className={linkBtn}>
              Schedule as deadline
            </Link>
          </>
        )}
        <ArchiveButton id={item.id} archived={archived} />
        {isOwner && <DeleteButton id={item.id} />}
      </div>

      {type === "goal" && goal && (
        <GoalCard item={item} goalRow={goal} checkins={checkins} today={today} showTitle={false} />
      )}
      {type === "goal" && !goal && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          This goal has no target yet.{" "}
          <Link href={`/items/${item.id}/edit`} className="underline">
            Set one
          </Link>
          .
        </p>
      )}

      {type === "backlog" && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-medium text-slate-700">Status</h2>
          <ItemDoneToggle target={{ itemId: item.id, occurrenceDate: null, prepStepId: null }} allowNote {...doneInfo(null, null)} />
        </section>
      )}

      {item.notes && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-medium text-slate-700">Notes</h2>
          <Linkified text={item.notes} className="mt-1 text-sm" />
        </section>
      )}

      {prepOnly.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-medium text-slate-700">Prep steps</h2>
          <ul className="mt-1 space-y-1 text-sm">
            {prepOnly.map((s) => (
              <li key={s.id}>
                {s.title} <span className="text-slate-500">· {describeOffset(s.offset_days)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {checklistSteps.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-medium text-slate-700">Checklist</h2>
          <p className="text-xs text-slate-500">Checked off on the day, under each date below.</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
            {checklistSteps.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ul>
        </section>
      )}

      {item.start_date && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-medium text-slate-700">Upcoming{archived && " (if restored)"}</h2>
          {scheduleError && <p className="mt-1 text-sm text-red-700">This item&apos;s repeat rule couldn&apos;t be read. Edit it to fix the schedule.</p>}
          {!scheduleError && upcoming.length === 0 && <p className="mt-1 text-sm text-slate-500">Nothing upcoming. All dates are in the past.</p>}
          <ul className="mt-1 divide-y divide-slate-100 text-sm">
            {upcoming.map((o) => (
              <li key={o.occurrenceDate} className="py-2">
                <div>
                  {formatISODate(o.date, "EEE, MMM d, yyyy")}
                  {o.endDate !== o.date && ` – ${formatISODate(o.endDate, "EEE, MMM d")}`}
                  {o.startTime && <span className="text-slate-500"> · {formatWallTime(o.startTime)}</span>}
                  {o.moved && <span className="text-amber-800"> · moved from {formatISODate(o.occurrenceDate, "MMM d")}</span>}
                </div>
                <div className="mt-1.5">
                  <ItemDoneToggle target={{ itemId: item.id, occurrenceDate: o.occurrenceDate, prepStepId: null }} size="sm" infoOnly={infoOnly} {...doneInfo(null, o.occurrenceDate)} />
                </div>
                {repeats && !archived && !doneInfo(null, o.occurrenceDate).done && (
                  <div className="mt-1.5">
                    <ItemOccurrenceControls itemId={item.id} occurrenceDate={o.occurrenceDate} date={o.date} time={o.startTime} moved={o.moved} />
                  </div>
                )}
                {o.prep.some((p) => p.offsetDays === 0) && (
                  <ul aria-label="Checklist" className="mt-2 space-y-1.5 border-l-2 border-slate-200 pl-3 text-xs text-slate-700">
                    {o.prep
                      .filter((p) => p.offsetDays === 0)
                      .map((p) => (
                        <li key={p.prepStepId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={doneInfo(p.prepStepId, o.occurrenceDate).done ? "text-slate-400 line-through" : ""}>{p.title}</span>
                          <ItemDoneToggle target={{ itemId: item.id, occurrenceDate: o.occurrenceDate, prepStepId: p.prepStepId }} size="sm" {...doneInfo(p.prepStepId, o.occurrenceDate)} />
                        </li>
                      ))}
                  </ul>
                )}
                {o.prep.some((p) => p.offsetDays > 0) && (
                  <ul className="mt-2 space-y-1.5 border-l-2 border-dashed border-slate-200 pl-3 text-xs text-slate-600">
                    {o.prep.filter((p) => p.offsetDays > 0).map((p) => (
                      <li key={p.prepStepId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          Prep: {p.title} · {formatISODate(p.date, "EEE, MMM d")}
                          {p.date < today && !doneInfo(p.prepStepId, o.occurrenceDate).done && <span className="text-amber-700"> (overdue)</span>}
                        </span>
                        <ItemDoneToggle target={{ itemId: item.id, occurrenceDate: o.occurrenceDate, prepStepId: p.prepStepId }} size="sm" {...doneInfo(p.prepStepId, o.occurrenceDate)} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {recent.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">Last 30 days</h3>
              <ul className="mt-1 space-y-1.5 text-sm">
                {recent.map((o) => (
                  <li key={o.occurrenceDate} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={doneInfo(null, o.occurrenceDate).done ? "text-slate-500" : "text-amber-800"}>
                      {formatISODate(o.date, "EEE, MMM d")}
                      {o.startTime && ` · ${formatWallTime(o.startTime)}`}
                    </span>
                    <ItemDoneToggle target={{ itemId: item.id, occurrenceDate: o.occurrenceDate, prepStepId: null }} size="sm" infoOnly={infoOnly} {...doneInfo(null, o.occurrenceDate)} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {skipped.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">Skipped dates</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {skipped.map((o) => (
                  <li key={o.id} className="flex items-center gap-2">
                    <span className="text-slate-500 line-through">{formatISODate(o.occurrence_date, "EEE, MMM d, yyyy")}</span>
                    <UndoSkipButton itemId={item.id} occurrenceDate={o.occurrence_date} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
