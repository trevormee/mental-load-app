import type { Metadata } from "next";
import Link from "next/link";
import { HatDot } from "@/components/HatChip";
import { requireUserId } from "@/lib/auth/session";
import { HOUSEHOLD_TZ } from "@/lib/config";
import { addDays, formatISODate, todayInTz } from "@/lib/dates/isoDate";
import { describeWhen, toExpandable, type ItemRow } from "@/lib/items/describe";
import { DATED_TYPES, ITEM_TYPES, ITEM_TYPE_LABELS } from "@/lib/items/input";
import { loadHousehold } from "@/lib/items/queries";
import { expandItem, type ItemType } from "@/lib/occurrences";

export const metadata: Metadata = { title: "Items" };

type Search = { hat?: string; type?: string; archived?: string };

function hrefWith(sp: Search, patch: Partial<Search>): string {
  const next = { ...sp, ...patch };
  const q = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
  const s = q.toString();
  return s ? `/items?${s}` : "/items";
}

function nextDate(row: ItemRow, today: string): string | null | "error" {
  try {
    const occ = expandItem(toExpandable({ ...row, status: "active" }), [], { start: today, end: addDays(today, 3 * 366) }, HOUSEHOLD_TZ);
    return occ[0]?.date ?? null;
  } catch {
    return "error";
  }
}

const chip = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm whitespace-nowrap ${
    active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

export default async function ItemsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { userId, supabase } = await requireUserId();
  const { hats, members } = await loadHousehold(supabase);
  const today = todayInTz(HOUSEHOLD_TZ);
  const archived = sp.archived === "1";
  const typeFilter = ITEM_TYPES.includes(sp.type as ItemType) ? (sp.type as ItemType) : null;
  const hatFilter = hats.some((h) => h.id === sp.hat) ? sp.hat! : null;

  let query = supabase.from("items").select("*").eq("status", archived ? "archived" : "active");
  if (typeFilter) query = query.eq("type", typeFilter);
  if (hatFilter) query = query.eq("hat_id", hatFilter);
  const { data: rows, error } = await query.order("created_at", { ascending: false });
  if (error) throw error;

  const hatById = new Map(hats.map((h) => [h.id, h]));

  // Backlog items are checked off once (no date); done ones get a ✓ and sink to the bottom.
  const backlogIds = rows.filter((r) => r.type === "backlog").map((r) => r.id);
  const backlogDone = new Set<string>();
  if (backlogIds.length) {
    const { data: doneRows, error: doneErr } = await supabase
      .from("completions")
      .select("item_id")
      .in("item_id", backlogIds)
      .is("occurrence_date", null)
      .is("prep_step_id", null);
    if (doneErr) throw doneErr;
    for (const d of doneRows) backlogDone.add(d.item_id);
  }
  const nameById = new Map(members.map((m) => [m.id, m.display_name]));

  type Row = { row: ItemRow; next: string | null | "error" };
  const withNext: Row[] = rows.map((row) => ({ row, next: DATED_TYPES.includes(row.type as ItemType) ? nextDate(row, today) : null }));
  const upcoming = withNext
    .filter((r) => DATED_TYPES.includes(r.row.type as ItemType) && r.next !== null)
    .sort((a, b) => (a.next === "error" ? "9" : a.next!).localeCompare(b.next === "error" ? "9" : b.next!));
  const past = withNext.filter((r) => DATED_TYPES.includes(r.row.type as ItemType) && r.next === null);
  const backlog = withNext
    .filter((r) => r.row.type === "backlog")
    .sort(
      (a, b) =>
        Number(backlogDone.has(a.row.id)) - Number(backlogDone.has(b.row.id)) ||
        (a.row.priority ?? 1e9) - (b.row.priority ?? 1e9) ||
        a.row.created_at.localeCompare(b.row.created_at),
    );
  const goals = withNext.filter((r) => r.row.type === "goal");

  const sections: [string, Row[]][] = [
    ["Coming up", upcoming],
    ["Backlog", backlog],
    ["Goals", goals],
    ["No upcoming dates", past],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{archived ? "Archived items" : "Items"}</h1>
        <Link
          href={`/items/new${typeFilter ? `?type=${typeFilter}` : ""}`}
          className="hidden rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:inline-block"
        >
          New item
        </Link>
      </div>

      <div className="space-y-2">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Filter by hat">
          <Link href={hrefWith(sp, { hat: undefined })} className={chip(!hatFilter)}>
            All hats
          </Link>
          {hats.map((h) => (
            <Link key={h.id} href={hrefWith(sp, { hat: h.id })} className={chip(hatFilter === h.id)}>
              <HatDot color={h.color} />
              {h.name}
            </Link>
          ))}
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Filter by type">
          <Link href={hrefWith(sp, { type: undefined })} className={chip(!typeFilter)}>
            All types
          </Link>
          {ITEM_TYPES.map((t) => (
            <Link key={t} href={hrefWith(sp, { type: t })} className={chip(typeFilter === t)}>
              {ITEM_TYPE_LABELS[t]}
            </Link>
          ))}
          <Link href={hrefWith(sp, { archived: archived ? undefined : "1" })} className={chip(archived)}>
            Archived
          </Link>
        </div>
      </div>

      {rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600">
          {archived ? "No archived items." : "Nothing here yet. "}
          {!archived && (
            <Link href="/items/new" className="text-blue-700 underline">
              Add your first item
            </Link>
          )}
        </p>
      )}

      {sections.map(([title, list]) =>
        list.length === 0 ? null : (
          <section key={title}>
            <h2 className="text-sm font-medium tracking-wide text-slate-500 uppercase">{title}</h2>
            <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
              {list.map(({ row, next }) => {
                const hat = hatById.get(row.hat_id);
                return (
                  <li key={row.id}>
                    <Link href={`/items/${row.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                      {hat && <HatDot color={hat.color} className="mt-1.5" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className={`font-medium break-words ${backlogDone.has(row.id) ? "text-slate-500 line-through" : ""}`}>
                            {backlogDone.has(row.id) && "✓ "}
                            {row.title}
                          </span>
                          <span className="text-xs text-slate-500">{ITEM_TYPE_LABELS[row.type as ItemType]}</span>
                          {row.visibility === "shared" && <span className="text-xs text-slate-500">· Shared</span>}
                          {row.owner_id !== userId && <span className="text-xs text-slate-500">· {nameById.get(row.owner_id)}</span>}
                          {row.assigned_to && (
                            <span className="text-xs text-slate-500">· for {row.assigned_to === userId ? "you" : nameById.get(row.assigned_to)}</span>
                          )}
                        </div>
                        <p className="truncate text-sm text-slate-600">{describeWhen(row)}</p>
                      </div>
                      {next && (
                        <span className={`shrink-0 text-sm ${next === "error" ? "text-red-700" : next === today ? "font-medium text-slate-900" : "text-slate-600"}`}>
                          {next === "error" ? "Bad rule" : next === today ? "Today" : formatISODate(next, next.slice(0, 4) === today.slice(0, 4) ? "MMM d" : "MMM d, yyyy")}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
