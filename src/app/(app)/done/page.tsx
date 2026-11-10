import type { Metadata } from "next";
import Link from "next/link";
import { HatDot } from "@/components/HatChip";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { formatISODate } from "@/lib/dates/isoDate";
import { buildDoneLog, monthBounds, recentMonths, type DoneRow } from "@/lib/done/doneLog";
import { loadHousehold } from "@/lib/items/queries";
import { formatInTimeZone } from "date-fns-tz";
import { UndoCompletionButton } from "./UndoCompletionButton";

export const metadata: Metadata = { title: "Done · Mental Load" };

type Search = { month?: string; hat?: string; who?: string };

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function hrefWith(sp: Search, patch: Partial<Search>): string {
  const q = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = q.toString();
  return s ? `/done?${s}` : "/done";
}

const chip = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm whitespace-nowrap ${
    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

export default async function DonePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { userId, supabase } = await requireUserId();
  const { hats, members } = await loadHousehold(supabase);

  const thisMonth = formatInTimeZone(new Date(), HOUSEHOLD_TZ, "yyyy-MM");
  const month = sp.month && MONTH_RE.test(sp.month) && sp.month <= thisMonth ? sp.month : thisMonth;
  const months = recentMonths(thisMonth, 12);
  const hatId = hats.some((h) => h.id === sp.hat) ? sp.hat! : null;
  const personId = members.some((m) => m.id === sp.who) ? sp.who! : null;

  // Everything from the oldest shown month (or the selected month, if older) through now.
  const oldest = month < months.at(-1)! ? month : months.at(-1)!;
  const { data: completions, error } = await supabase
    .from("completions")
    .select("id, item_id, prep_step_id, occurrence_date, completed_by, completed_at, note")
    .gte("completed_at", monthBounds(oldest, HOUSEHOLD_TZ).start)
    .lt("completed_at", monthBounds(thisMonth, HOUSEHOLD_TZ).end)
    .order("completed_at", { ascending: false })
    .limit(5000);
  if (error) throw error;

  const itemIds = [...new Set(completions.map((c) => c.item_id))];
  const stepIds = [...new Set(completions.map((c) => c.prep_step_id).filter((x): x is string => x !== null))];
  const [items, steps] = await Promise.all([
    itemIds.length ? supabase.from("items").select("id, title, hat_id").in("id", itemIds) : Promise.resolve({ data: [], error: null }),
    stepIds.length ? supabase.from("prep_steps").select("id, title").in("id", stepIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (items.error) throw items.error;
  if (steps.error) throw steps.error;
  const itemById = new Map(items.data.map((i) => [i.id, i]));
  const stepTitle = new Map(steps.data.map((s) => [s.id, s.title]));

  const rows: DoneRow[] = completions.flatMap((c) => {
    const item = itemById.get(c.item_id);
    if (!item) return [];
    return [{
      id: c.id,
      itemId: c.item_id,
      prepStepId: c.prep_step_id,
      occurrenceDate: c.occurrence_date,
      completedBy: c.completed_by,
      completedAt: c.completed_at,
      note: c.note,
      itemTitle: item.title,
      hatId: item.hat_id,
      prepTitle: c.prep_step_id ? (stepTitle.get(c.prep_step_id) ?? "Prep step") : null,
    }];
  });

  const log = buildDoneLog(rows, { month, hatId, personId }, months, HOUSEHOLD_TZ);
  const hatById = new Map(hats.map((h) => [h.id, h]));
  const nameOf = (id: string) => (id === userId ? "You" : (members.find((m) => m.id === id)?.display_name ?? "Someone"));
  const maxCount = Math.max(1, ...log.counts.map((c) => c.count));
  const monthLabel = (m: string) => formatISODate(`${m}-01`, "MMMM yyyy");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Done</h1>
        <p className="text-sm text-slate-600">Everything checked off, newest first.</p>
      </div>

      <section aria-label="Completions per month" className="rounded-lg border border-slate-200 bg-white p-3">
        {/* Newest first + row-reverse: oldest on the left, and narrow screens open scrolled to the current month. */}
        <div className="flex flex-row-reverse items-end gap-1 overflow-x-auto">
          {log.counts.map((c) => (
            <Link
              key={c.month}
              href={hrefWith(sp, { month: c.month === thisMonth ? undefined : c.month })}
              className={`flex min-w-9 flex-1 flex-col items-center gap-1 rounded-md p-1 text-xs ${c.month === month ? "bg-slate-100 font-medium" : "hover:bg-slate-50"}`}
              aria-current={c.month === month ? "page" : undefined}
              title={`${monthLabel(c.month)}: ${c.count} done`}
            >
              <span className="text-slate-700">{c.count}</span>
              <span className="block w-full rounded-sm bg-green-600/80" style={{ height: `${Math.max(2, (c.count / maxCount) * 48)}px` }} aria-hidden />
              <span className="text-slate-500">{formatISODate(`${c.month}-01`, "MMM")}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="space-y-2">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Filter by hat">
          <Link href={hrefWith(sp, { hat: undefined })} className={chip(!hatId)}>
            All hats
          </Link>
          {hats.map((h) => (
            <Link key={h.id} href={hrefWith(sp, { hat: h.id })} className={chip(hatId === h.id)}>
              <HatDot color={h.color} />
              {h.name}
            </Link>
          ))}
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Filter by person">
          <Link href={hrefWith(sp, { who: undefined })} className={chip(!personId)}>
            Everyone
          </Link>
          {members.map((m) => (
            <Link key={m.id} href={hrefWith(sp, { who: m.id })} className={chip(personId === m.id)}>
              {m.id === userId ? "Me" : m.display_name}
            </Link>
          ))}
        </div>
      </div>

      <section>
        <h2 className="text-lg font-semibold">
          {monthLabel(month)} <span className="text-sm font-normal text-slate-500">· {log.total} done</span>
        </h2>
        {log.days.length === 0 && (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600">
            Nothing checked off {month === thisMonth ? "yet this month" : "this month"}.
          </p>
        )}
        <div className="mt-3 space-y-4">
          {log.days.map((d) => (
            <div key={d.day}>
              <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">{formatISODate(d.day, "EEEE, MMM d")}</h3>
              <ul className="mt-1 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {d.rows.map((r) => {
                  const hat = hatById.get(r.hatId);
                  return (
                    <li key={r.id} className="flex items-start gap-3 px-4 py-2.5">
                      {hat && <HatDot color={hat.color} className="mt-1.5" />}
                      <div className="min-w-0 flex-1">
                        <Link href={`/items/${r.itemId}`} className="font-medium break-words hover:underline">
                          {r.prepTitle ? (
                            <>
                              Prep: {r.prepTitle} <span className="font-normal text-slate-500">for {r.itemTitle}</span>
                            </>
                          ) : (
                            r.itemTitle
                          )}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {nameOf(r.completedBy)} · {formatInTimeZone(new Date(r.completedAt), HOUSEHOLD_TZ, "h:mm a")}
                          {r.occurrenceDate && ` · for ${formatISODate(r.occurrenceDate, "MMM d")}`}
                        </p>
                        {r.note && <p className="mt-0.5 text-sm text-slate-700">{r.note}</p>}
                      </div>
                      <UndoCompletionButton id={r.id} itemId={r.itemId} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
