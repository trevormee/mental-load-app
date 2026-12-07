"use client";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { DatesSetArg, EventClickArg, EventDropArg, EventInput } from "@fullcalendar/core";
import type { DateClickArg } from "@fullcalendar/interaction";
import { formatInTimeZone } from "date-fns-tz";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { HatDot } from "@/components/HatChip";
import { hatPrefix } from "@/lib/hats/appearance";
import type { OccurrenceChange } from "@/components/OccurrenceControls";
import { dragOccurrence, resetOccurrence, type OccurrenceResult } from "@/app/(app)/items/occurrenceActions";
import { OccurrenceDialog } from "./OccurrenceDialog";
import {
  DEFAULT_FILTERS,
  checklistOf,
  checklistsByOccurrence,
  filtersToParams,
  matchesFilters,
  onCalendar,
  type CalendarEntry,
  type CalendarFilters,
  type CalendarView as View,
} from "@/lib/calendar/entries";
import { addDays, formatISODate, formatWallTime, toISODate } from "@/lib/dates/isoDate";
import { ITEM_TYPES, ITEM_TYPE_LABELS } from "@/lib/items/input";
import type { HatRow, MemberRow } from "@/lib/items/queries";
import type { ItemType } from "@/lib/occurrences";

type Range = { start: string; end: string };
type Loaded = { range: Range; key: number; entries: CalendarEntry[]; brokenItemIds: string[] };

const chip = (on: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs whitespace-nowrap ${
    on ? "border-slate-300 bg-white text-slate-800" : "border-slate-200 bg-slate-100 text-slate-400 line-through"
  }`;

export default function CalendarView({
  hats,
  members,
  me,
  tz,
  initialView,
  initialDate,
  initialFilters,
}: {
  hats: HatRow[];
  members: MemberRow[];
  me: string;
  tz: string;
  initialView: View | null;
  initialDate: string | null;
  initialFilters: CalendarFilters;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<CalendarFilters>(initialFilters);
  const [range, setRange] = useState<Range | null>(null);
  const [view, setView] = useState<{ type: string; date: string } | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; undo?: () => Promise<OccurrenceResult> } | null>(null);

  // This component only renders in the browser (loaded with ssr: false), so window is available.
  const [startView] = useState<View>(
    () => initialView ?? (window.matchMedia("(max-width: 639px)").matches ? "listWeek" : "dayGridMonth"),
  );

  // Fetch entries for the visible range.
  useEffect(() => {
    if (!range) return;
    const ctrl = new AbortController();
    setError(null);
    fetch(`/api/calendar?start=${range.start}&end=${range.end}`, { signal: ctrl.signal, cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as Omit<Loaded, "range" | "key">;
        setLoaded({ range, key: reloadKey, ...body });
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setError("Couldn't load the calendar. Check your connection and try again.");
      });
    return () => ctrl.abort();
  }, [range, router, reloadKey]);

  // Keep view, date and filters in the URL (no navigation), so refresh/back keep your place.
  useEffect(() => {
    if (!view) return;
    const params = new URLSearchParams(window.location.search);
    params.set("v", view.type);
    params.set("d", view.date);
    filtersToParams(filters, params);
    window.history.replaceState(null, "", `?${params.toString()}`);
  }, [view, filters]);

  const onDatesSet = useCallback((arg: DatesSetArg) => {
    // timeZone is UTC, so the UTC date of these Dates is the household calendar date.
    const start = toISODate(arg.start);
    const end = addDays(toISODate(arg.end), -1); // FullCalendar's end is exclusive
    setRange((r) => (r && r.start === start && r.end === end ? r : { start, end }));
    setView({ type: arg.view.type, date: toISODate(arg.view.currentStart) });
  }, []);

  const hatById = useMemo(() => new Map(hats.map((h) => [h.id, h])), [hats]);
  const reloading = loaded !== null && loaded.key !== reloadKey;
  const selected = loaded?.entries.find((e) => e.id === selectedId) ?? null;
  const checklists = useMemo(() => checklistsByOccurrence(loaded?.entries ?? []), [loaded]);
  const nameOf = (id: string | null) => (id === null ? null : id === me ? "you" : (members.find((m) => m.id === id)?.display_name ?? null));

  function onOccurrenceChanged(change: OccurrenceChange) {
    const entry = loaded?.entries.find((e) => e.itemId === change.itemId && e.occurrenceDate === change.occurrenceDate);
    const what = `${entry?.itemTitle ?? "Item"} on ${change.occurrenceDate}`;
    const reset = () => resetOccurrence(change.itemId, change.occurrenceDate);
    setNotice(
      change.kind === "skipped"
        ? { text: `Skipped ${what}.`, undo: reset }
        : change.kind === "moved"
          ? { text: `Moved ${what}.`, undo: reset }
          : { text: `${what} is back on its usual date.` },
    );
    setReloadKey((k) => k + 1);
  }

  async function undo(fn: () => Promise<OccurrenceResult>) {
    const res = await fn();
    setNotice(res.ok ? { text: "Undone." } : { text: res.message });
    setReloadKey((k) => k + 1);
  }

  /** Drag & drop: one-off items get new dates; repeating items move just this date. */
  async function onDrop(info: EventDropArg) {
    const entry = loaded?.entries.find((e) => e.id === info.event.id);
    if (!entry || !info.event.start) return info.revert();
    // timeZone is UTC, so the UTC parts are the household wall-clock date/time.
    const iso = info.event.start.toISOString();
    const newDate = iso.slice(0, 10);
    const newTime = info.event.allDay ? null : iso.slice(11, 16);
    const oldDate = entry.start.slice(0, 10);
    const oldTime = entry.allDay ? null : entry.start.slice(11, 16);
    setNotice({ text: `Moving ${entry.itemTitle}…` });
    const res = await dragOccurrence(entry.itemId, entry.occurrenceDate, newDate, newTime);
    if (!res.ok) {
      info.revert();
      setNotice({ text: res.message });
      return;
    }
    // A one-off item's occurrence key is its date, so after the move it's the new date.
    const key = entry.repeats ? entry.occurrenceDate : newDate;
    setNotice({
      text: `Moved ${entry.itemTitle} to ${formatISODate(newDate, "EEE, MMM d")}${newTime ? ` ${formatWallTime(newTime)}` : ""}${entry.repeats ? " (this date only)" : ""}.`,
      undo: () => dragOccurrence(entry.itemId, key, oldDate, oldTime),
    });
    setReloadKey((k) => k + 1);
  }
  const loading = range !== null && (loaded === null || loaded.range !== range || reloading) && !error;

  const events: EventInput[] = useMemo(() => {
    if (!loaded) return [];
    return loaded.entries
      .filter((e) => onCalendar(e) && matchesFilters(e, filters, me))
      .map((e) => {
        const hat = hatById.get(e.hatId);
        const color = hat?.color ?? "#64748b";
        const prep = e.kind === "prep";
        const list = checklistOf(checklists, e);
        const progress = list.length ? ` (${list.filter((c) => c.done).length}/${list.length})` : "";
        return {
          id: e.id,
          title: `${e.done ? "✓ " : ""}${hatPrefix(hat)}${e.title}${progress}${e.moved ? " (moved)" : ""}`,
          start: e.start,
          end: e.end ?? undefined,
          allDay: e.allDay,
          // Theme-aware via CSS variables (see globals.css); hat colors stay as chosen.
          backgroundColor: prep ? "var(--color-white)" : color,
          borderColor: color,
          textColor: prep ? "var(--color-slate-700)" : "#ffffff",
          classNames: [prep ? "ml-prep" : "ml-occ", e.itemType === "deadline" ? "ml-deadline" : "", e.done ? "ml-done" : ""].filter(Boolean),
          // Prep steps follow their item, so only the item itself can be dragged.
          editable: e.kind === "occurrence",
          extendedProps: { itemId: e.itemId },
        };
      });
  }, [loaded, filters, me, hatById, checklists]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const others = members.filter((m) => m.id !== me);
  const activeFilters =
    filters.hiddenHats.length + filters.hiddenTypes.length + Number(!filters.showPrep) + Number(!filters.showDone) + Number(filters.person !== "all");
  const filtered = activeFilters > 0;

  return (
    <div className="space-y-3">
      {/* Phones: filters fold behind a button. Larger screens: always shown. */}
      <div className="flex items-center gap-3 sm:hidden">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="calendar-filters"
          onClick={() => setFiltersOpen((o) => !o)}
          className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700"
        >
          Filters{filtered ? ` (${activeFilters})` : ""} {filtersOpen ? "▴" : "▾"}
        </button>
        <span className="ml-auto text-xs text-slate-500">{loading ? "Loading…" : ""}</span>
      </div>
      <div id="calendar-filters" className={`${filtersOpen ? "flex" : "hidden"} flex-wrap items-center gap-x-3 gap-y-2 sm:flex`}>
        <div className="flex flex-wrap gap-1.5" aria-label="Show hats">
          {hats.map((h) => {
            const on = !filters.hiddenHats.includes(h.id);
            return (
              <button key={h.id} type="button" aria-pressed={on} className={chip(on)} onClick={() => setFilters((f) => ({ ...f, hiddenHats: toggle(f.hiddenHats, h.id) }))}>
                <HatDot hat={h} />
                {h.name}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Show types">
          {ITEM_TYPES.filter((t): t is ItemType => t !== "goal" && t !== "backlog").map((t) => {
            const on = !filters.hiddenTypes.includes(t);
            return (
              <button key={t} type="button" aria-pressed={on} className={chip(on)} onClick={() => setFilters((f) => ({ ...f, hiddenTypes: toggle(f.hiddenTypes, t) }))}>
                {ITEM_TYPE_LABELS[t]}
              </button>
            );
          })}
          <button type="button" aria-pressed={filters.showPrep} className={chip(filters.showPrep)} onClick={() => setFilters((f) => ({ ...f, showPrep: !f.showPrep }))}>
            Prep steps
          </button>
          <button type="button" aria-pressed={filters.showDone} className={chip(filters.showDone)} onClick={() => setFilters((f) => ({ ...f, showDone: !f.showDone }))}>
            Done
          </button>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          Show
          <select
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
            value={filters.person}
            onChange={(e) => setFilters((f) => ({ ...f, person: e.target.value }))}
          >
            <option value="all">Everyone</option>
            <option value="mine">Mine</option>
            {others.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}&apos;s
              </option>
            ))}
            <option value="shared">Shared only</option>
          </select>
        </label>
        {filtered && (
          <button type="button" className="text-xs text-slate-600 underline" onClick={() => setFilters(DEFAULT_FILTERS)}>
            Clear filters
          </button>
        )}
        <span className="ml-auto hidden text-xs text-slate-500 sm:inline" aria-live="polite">
          {loading ? "Loading…" : ""}
        </span>
      </div>

      {notice && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-md bg-slate-900 px-3 py-2 text-sm text-white">
          <span>{notice.text}</span>
          {notice.undo && (
            <button type="button" className="font-medium underline" onClick={() => undo(notice.undo!)}>
              Undo
            </button>
          )}
          <button type="button" className="ml-auto text-slate-300 hover:text-white" aria-label="Dismiss" onClick={() => setNotice(null)}>
            ✕
          </button>
        </div>
      )}

      {selected && (
        <OccurrenceDialog
          entry={selected}
          hatName={hatById.get(selected.hatId)?.name ?? ""}
          hat={hatById.get(selected.hatId) ?? { color: "#64748b", icon: null, show_color: true }}
          doneByName={nameOf(selected.doneBy)}
          checklist={selected.kind === "occurrence" ? checklistOf(checklists, selected) : []}
          nameOf={nameOf}
          onDoneChanged={() => setReloadKey((k) => k + 1)}
          onClose={() => setSelectedId(null)}
          onChanged={onOccurrenceChanged}
        />
      )}

      {error && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {loaded && loaded.brokenItemIds.length > 0 && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {loaded.brokenItemIds.length === 1 ? "One item has" : `${loaded.brokenItemIds.length} items have`} a repeat rule that couldn&apos;t be read and
          {loaded.brokenItemIds.length === 1 ? " isn't" : " aren't"} shown.{" "}
          {loaded.brokenItemIds.slice(0, 3).map((id) => (
            <a key={id} href={`/items/${id}/edit`} className="underline">
              Fix
            </a>
          ))}
        </p>
      )}

      <div className="ml-calendar rounded-lg border border-slate-200 bg-white p-2 sm:p-3">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          // Render wall-clock strings exactly as given (see lib/calendar/entries.ts).
          timeZone="UTC"
          // "Now" in the household's timezone, expressed as wall-clock time.
          now={() => formatInTimeZone(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss")}
          nowIndicator
          initialView={startView}
          initialDate={initialDate ?? undefined}
          headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek" }}
          buttonText={{ today: "Today", month: "Month", week: "Week", day: "Day", list: "Agenda" }}
          views={{
            listWeek: { listDayFormat: { weekday: "long", month: "short", day: "numeric" }, listDaySideFormat: false },
          }}
          firstDay={0}
          // Time grids scroll inside a fixed height (opening at scrollTime) instead of showing all 24 hours.
          height={(view?.type ?? startView).startsWith("timeGrid") ? 720 : "auto"}
          dayMaxEvents={4}
          scrollTime="07:00:00"
          slotEventOverlap={false}
          eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
          noEventsContent="Nothing scheduled."
          events={events}
          datesSet={onDatesSet}
          // Drag to move (hold briefly on touch screens). Length stays the same; all-day ↔ timed isn't allowed.
          editable
          eventDurationEditable={false}
          eventLongPressDelay={400}
          eventAllow={(drop, dragged) => drop.allDay === dragged?.allDay}
          eventDrop={onDrop}
          eventClick={(arg: EventClickArg) => {
            arg.jsEvent.preventDefault();
            setSelectedId(arg.event.id);
          }}
          dateClick={(arg: DateClickArg) => {
            const date = arg.dateStr.slice(0, 10);
            const time = arg.allDay ? "" : `&time=${arg.dateStr.slice(11, 16)}`;
            router.push(`/items/new?date=${date}${time}`);
          }}
        />
      </div>
      <p className="text-xs text-slate-500">
        Times are shown in the household timezone. Click a day to add an item there. Drag an item to move it (repeating items: just that date). Dashed entries are prep steps; (1/3) shows checklist progress.
      </p>
    </div>
  );
}

