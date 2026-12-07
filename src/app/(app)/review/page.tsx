import type { Metadata } from "next";
import Link from "next/link";
import { HatDot } from "@/components/HatChip";
import { requireUserId } from "@/lib/auth/session";
import { DEFAULT_FILTERS, matchesFilters } from "@/lib/calendar/entries";
import { loadCalendarEntries } from "@/lib/calendar/load";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { addDays, formatISODate, formatWallTime, isISODate, todayInTz, zonedInstant } from "@/lib/dates/isoDate";
import { goalsDueForCheckin } from "@/lib/goals/due";
import { loadHousehold } from "@/lib/items/queries";
import { buildReview, type ReviewRow, type RowGroup } from "@/lib/review/build";
import { PERIOD_LABELS, REVIEW_PERIODS, defaultPeriod, reviewRange, type ReviewPeriod } from "@/lib/review/periods";
import { ItemDoneToggle } from "../items/[id]/ItemOccurrenceControls";
import { ReviewSection as Section } from "./ReviewSection";

export const metadata: Metadata = { title: "Review" };

type Search = { p?: string; d?: string; who?: string };

function href(sp: Search, patch: Partial<Search>): string {
  const q = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
  const s = q.toString();
  return s ? `/review?${s}` : "/review";
}

const chip = (active: boolean) =>
  `inline-flex items-center rounded-full border px-3 py-1 text-sm whitespace-nowrap ${
    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

/** Done rows (and done checklist entries) in a section, for its "Show done (n)" toggle. */
function doneCount(groups: RowGroup[]): number {
  return groups.flatMap((g) => g.rows).reduce((n, r) => n + Number(r.done) + r.checklist.filter((c) => c.done).length, 0);
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { userId, supabase } = await requireUserId();
  const today = todayInTz(HOUSEHOLD_TZ);
  const period: ReviewPeriod = REVIEW_PERIODS.includes(sp.p as ReviewPeriod) ? (sp.p as ReviewPeriod) : defaultPeriod(today);
  const anchor = sp.d && isISODate(sp.d) ? sp.d : today;
  const range = reviewRange(period, today, anchor);

  const { hats, members } = await loadHousehold(supabase);
  const person = sp.who === "mine" || sp.who === "shared" || members.some((m) => m.id === sp.who) ? sp.who! : "all";
  const loadStart = addDays(today, -30) < range.start ? addDays(today, -30) : range.start;
  const lookStart = zonedInstant(range.lookback.start, "00:00", HOUSEHOLD_TZ).toISOString();
  const lookEnd = zonedInstant(addDays(range.lookback.end, 1), "00:00", HOUSEHOLD_TZ).toISOString();

  const [{ entries, brokenItemIds }, dueGoals, lookback] = await Promise.all([
    loadCalendarEntries(supabase, { start: loadStart, end: range.end }, HOUSEHOLD_TZ),
    range.current ? goalsDueForCheckin(supabase, today) : Promise.resolve([]),
    supabase
      .from("completions")
      .select("id, item_id, prep_step_id, completed_by, completed_at")
      .gte("completed_at", lookStart)
      .lt("completed_at", lookEnd)
      .order("completed_at", { ascending: false })
      .limit(1000),
  ]);
  if (lookback.error) throw lookback.error;

  const review = buildReview(
    entries.filter((e) => matchesFilters(e, { ...DEFAULT_FILTERS, person }, userId)),
    range,
    today,
  );

  // Looking back: completions in the previous period (respecting "Mine").
  const lookRows = lookback.data.filter((c) => person !== "mine" || c.completed_by === userId || false);
  const lookItemIds = [...new Set(lookRows.map((c) => c.item_id))];
  const lookItems = lookItemIds.length
    ? ((await supabase.from("items").select("id, title, hat_id").in("id", lookItemIds)).data ?? [])
    : [];
  const lookItemById = new Map(lookItems.map((i) => [i.id, i]));
  const lookByHat = new Map<string, number>();
  for (const c of lookRows) {
    const h = lookItemById.get(c.item_id)?.hat_id;
    if (h) lookByHat.set(h, (lookByHat.get(h) ?? 0) + 1);
  }

  const hatById = new Map(hats.map((h) => [h.id, h]));
  const nameOf = (id: string | null) => (id === null ? null : id === userId ? "you" : (members.find((m) => m.id === id)?.display_name ?? null));
  const others = members.filter((m) => m.id !== userId);
  const empty =
    review.total === 0 && review.needsAttention.length === 0 && dueGoals.length === 0;

  function Row({ r, showDate }: { r: ReviewRow; showDate: boolean }) {
    const hat = hatById.get(r.hatId);
    const when = [
      showDate ? (r.endDate !== r.date ? `${formatISODate(r.date, "EEE, MMM d")} – ${formatISODate(r.endDate, "EEE, MMM d")}` : formatISODate(r.date, "EEE, MMM d")) : null,
      r.time ? formatWallTime(r.time) : null,
      !showDate && r.endDate !== r.date ? `through ${formatISODate(r.endDate, "EEE, MMM d")}` : null,
      r.kind === "prep" && r.parentDate ? `for ${formatISODate(r.parentDate, "MMM d")}` : null,
      r.assignedTo ? `for ${nameOf(r.assignedTo)}` : null,
      r.checklist.length > 0 ? `checklist ${r.checklist.filter((c) => c.done).length}/${r.checklist.length}` : null,
      r.moved ? "moved" : null,
      r.alsoMissed > 0 ? `+${r.alsoMissed} earlier missed` : null,
    ].filter(Boolean);
    return (
      <li data-done={r.done || undefined} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
        {hat && <HatDot hat={hat} className="mt-1.5" />}
        <div className="min-w-0 flex-1">
          <Link href={`/items/${r.itemId}`} className={`break-words hover:underline ${r.kind === "prep" ? "italic" : "font-medium"} ${r.done ? "text-slate-400 line-through" : ""}`}>
            {r.title}
          </Link>
          {when.length > 0 && <p className="text-xs text-slate-500">{when.join(" · ")}</p>}
        </div>
        <ItemDoneToggle
          target={{ itemId: r.itemId, occurrenceDate: r.occurrenceDate, prepStepId: r.prepStepId }}
          done={r.done}
          doneByName={nameOf(r.doneBy)}
          infoOnly={r.infoOnly}
          doneWithParent={r.doneWithParent}
          size="sm"
        />
        {r.checklist.length > 0 && (
          <ul aria-label={`${r.itemTitle} checklist`} className="ml-5 basis-full space-y-1 border-l-2 border-slate-200 pl-3">
            {r.checklist.map((c) => (
              <li key={c.key} data-done={c.done || undefined} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className={`min-w-0 flex-1 break-words ${c.done ? "text-slate-400 line-through" : "text-slate-700"}`}>{c.title}</span>
                <ItemDoneToggle
                  target={{ itemId: c.itemId, occurrenceDate: c.occurrenceDate, prepStepId: c.prepStepId }}
                  done={c.done}
                  doneByName={nameOf(c.doneBy)}
                  doneWithParent={c.doneWithParent}
                  size="sm"
                />
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  }

  function Groups({ groups, showDate }: { groups: RowGroup[]; showDate: boolean }) {
    return (
      <div className="space-y-3">
        {groups.map((g) => (
          <div key={g.start + g.label} className="review-group">
            {g.label && <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase">{g.label}</h3>}
            <ul className="divide-y divide-slate-100">
              {g.rows.map((r) => (
                <Row key={r.key} r={r} showDate={showDate} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Review</h1>
      </div>

      <nav aria-label="Period" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {REVIEW_PERIODS.map((p) => (
          <Link key={p} href={href({ who: sp.who }, { p })} className={chip(p === period)} aria-current={p === period ? "page" : undefined}>
            {PERIOD_LABELS[p]}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        {range.prev && (
          <Link href={href(sp, { p: period, d: range.prev })} aria-label="Previous period" className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            ←
          </Link>
        )}
        <h2 className="text-lg font-semibold">{range.title}</h2>
        {range.next && (
          <Link href={href(sp, { p: period, d: range.next })} aria-label="Next period" className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50">
            →
          </Link>
        )}
        {!range.current && (
          <Link href={href(sp, { p: period, d: undefined })} className="text-sm text-blue-700 underline">
            Back to current
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <p className="text-slate-600">
          {review.total} {review.total === 1 ? "thing" : "things"} · {review.doneInPeriod} done
          {review.needsAttention.length > 0 && ` · ${review.needsAttention.length} need attention`}
        </p>
        <label className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-600">
          Show
          <span className="inline-flex flex-wrap gap-1">
            {[
              ["all", "Everyone"],
              ["mine", "Mine"],
              ...others.map((m) => [m.id, `${m.display_name}'s`]),
              ["shared", "Shared"],
            ].map(([v, label]) => (
              <Link key={v} href={href(sp, { who: v === "all" ? undefined : v })} className={`rounded-full border px-2 py-0.5 ${person === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}>
                {label}
              </Link>
            ))}
          </span>
        </label>
      </div>

      {brokenItemIds.length > 0 && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {brokenItemIds.length} item(s) have a repeat rule that couldn&apos;t be read and aren&apos;t included.
        </p>
      )}

      {review.needsAttention.length > 0 && (
        <Section title="Needs attention" hint="Past dates from the last 30 days that aren't checked off." tone="warn">
          <ul className="divide-y divide-amber-100">
            {review.needsAttention.map((r) => (
              <Row key={r.key} r={r} showDate />
            ))}
          </ul>
        </Section>
      )}

      {dueGoals.length > 0 && (
        <Section title="Goal check-ins due">
          <ul className="space-y-1 text-sm">
            {dueGoals.map((g) => (
              <li key={g.id}>
                <Link href="/goals" className="text-blue-700 underline">
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {review.startNow.length > 0 && (
        <Section title="Start now" hint="Prep steps that fall in this period." doneToggle={{ id: "startNow", doneCount: doneCount(review.startNow) }}>
          <Groups groups={review.startNow} showDate />
        </Section>
      )}

      {!range.long && review.byDay.length > 0 && (
        <Section title={period === "today" ? "Today" : "Day by day"} doneToggle={{ id: "byDay", doneCount: doneCount(review.byDay) }}>
          <Groups groups={period === "today" ? review.byDay.map((g) => ({ ...g, label: "" })) : review.byDay} showDate={false} />
        </Section>
      )}

      {review.heavyWeeks.length > 0 && (
        <Section title="Heavy weeks" hint="Weeks with a lot going on. Plan ahead or move things." tone="warn">
          <ul className="space-y-1 text-sm">
            {review.heavyWeeks.map((w) => (
              <li key={w.start}>
                <span className="font-medium">Week of {formatISODate(w.start, "MMM d")}</span>: {w.reasons.join("; ")}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {review.deadlines.length > 0 && (
        <Section title="Deadlines" doneToggle={{ id: "deadlines", doneCount: doneCount(review.deadlines) }}>
          <Groups groups={review.deadlines} showDate />
        </Section>
      )}

      {review.events.length > 0 && (
        <Section title="Events" doneToggle={{ id: "events", doneCount: doneCount(review.events) }}>
          <Groups groups={review.events} showDate />
        </Section>
      )}

      {review.recurring.length > 0 && (
        <Section
          title="Repeating"
          hint="Summarized for longer periods. Done = every date in the period checked off."
          doneToggle={{ id: "recurring", doneCount: review.recurring.filter((s) => s.doneCount === s.count).length }}
        >
          <ul className="divide-y divide-slate-100 text-sm">
            {review.recurring.map((s) => {
              const hat = hatById.get(s.hatId);
              return (
                <li key={s.itemId} data-done={s.doneCount === s.count || undefined} className="flex flex-wrap items-center gap-x-3 py-2">
                  {hat && <HatDot hat={hat} />}
                  <Link href={`/items/${s.itemId}`} className="font-medium hover:underline">
                    {s.title}
                  </Link>
                  <span className="text-slate-500">
                    {s.count}× {s.doneCount > 0 && `· ${s.doneCount} done`}
                    {s.nextDate && ` · next ${formatISODate(s.nextDate, "EEE, MMM d")}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {empty && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600">
          Nothing scheduled for {range.title}.
        </p>
      )}

      <Section title="Looking back" hint={`What got done ${formatISODate(range.lookback.start, "MMM d")} – ${formatISODate(range.lookback.end, "MMM d")}.`}>
        {lookRows.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing checked off then.</p>
        ) : (
          <div className="space-y-2 text-sm">
            <p>
              <span className="font-medium">{lookRows.length}</span> done
              {lookByHat.size > 0 && " · "}
              {[...lookByHat.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([h, n]) => `${hatById.get(h)?.name ?? "?"} ${n}`)
                .join(" · ")}
            </p>
            <ul className="space-y-0.5 text-slate-600">
              {lookRows.slice(0, 8).map((c) => (
                <li key={c.id}>✓ {lookItemById.get(c.item_id)?.title ?? "Item"}{c.prep_step_id ? " (prep)" : ""}</li>
              ))}
            </ul>
            {lookRows.length > 8 && (
              <Link href="/done" className="text-blue-700 underline">
                See all in Done
              </Link>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
