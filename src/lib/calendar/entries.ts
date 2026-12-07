/**
 * Calendar entries: occurrences + prep-step occurrences shaped for display. Pure and tested.
 *
 * Prep steps with offset 0 are the occurrence's **checklist** (kind "checklist"): they belong to
 * that day's occurrence and are shown under it, never as their own calendar entries.
 * When the main occurrence is done, its prep steps and checklist count as done too
 * (`doneWithParent`, computed — undoing the parent brings them back).
 *
 * Times are *household wall-clock* strings without an offset (e.g. "2026-11-12T14:00:00").
 * The calendar renders them in UTC mode so they display exactly as written, regardless of the
 * viewer's browser timezone. All-day ends are exclusive (FullCalendar convention).
 */
import { addDays, type ISODate } from "@/lib/dates/isoDate";
import { completionKey } from "@/lib/done/doneLog";
import type { ItemType, Occurrence, PrepOccurrence } from "@/lib/occurrences";

export interface EntryItemInfo {
  id: string;
  title: string;
  type: ItemType;
  hatId: string;
  ownerId: string;
  assignedTo: string | null;
  visibility: "private" | "shared";
  /** Has an RRULE, so single dates can be skipped/moved. */
  repeats: boolean;
  /** Informational (e.g. a holiday): the main occurrence has no check-off. Prep steps still do. */
  infoOnly?: boolean;
}

export interface CalendarEntry {
  /** Unique per entry, stable across refetches. */
  id: string;
  kind: "occurrence" | "prep" | "checklist";
  itemId: string;
  /** Original occurrence date (stable key for overrides/completions). */
  occurrenceDate: ISODate;
  title: string;
  /** The item's own title (without "Due:"/"Prep:" decorations). */
  itemTitle: string;
  repeats: boolean;
  /** Wall-clock: "YYYY-MM-DD" (all-day) or "YYYY-MM-DDTHH:MM:00". */
  start: string;
  /** Exclusive for all-day; null when unknown (timed event without end time). */
  end: string | null;
  allDay: boolean;
  itemType: ItemType;
  hatId: string;
  ownerId: string;
  assignedTo: string | null;
  visibility: "private" | "shared";
  moved: boolean;
  /** For prep entries: the date of the item it prepares for. */
  parentDate?: ISODate;
  prepStepId: string | null;
  /** Checked off (itself, or via a done parent)? `doneBy` is the completer's user id. */
  done: boolean;
  doneBy: string | null;
  /** Prep/checklist only: done because the main occurrence is done (no completion of its own). */
  doneWithParent: boolean;
  /** Nothing to check off (informational occurrence); never true for prep steps. */
  infoOnly: boolean;
}

/** completionKey → completed_by. */
export type CompletionLookup = ReadonlyMap<string, string>;

export function occurrenceEntry(o: Occurrence, item: EntryItemInfo, done: CompletionLookup = new Map()): CalendarEntry {
  const doneBy = done.get(completionKey(item.id, null, o.occurrenceDate)) ?? null;
  const base = {
    id: `o:${item.id}:${o.occurrenceDate}`,
    kind: "occurrence" as const,
    itemId: item.id,
    occurrenceDate: o.occurrenceDate,
    title: item.type === "deadline" ? `Due: ${item.title}` : item.title,
    itemTitle: item.title,
    repeats: item.repeats,
    itemType: item.type,
    hatId: item.hatId,
    ownerId: item.ownerId,
    assignedTo: item.assignedTo,
    visibility: item.visibility,
    moved: o.moved,
    prepStepId: null,
    done: doneBy !== null,
    doneBy,
    doneWithParent: false,
    infoOnly: item.infoOnly ?? false,
  };
  if (o.allDay) {
    return { ...base, start: o.date, end: addDays(o.endDate, 1), allDay: true };
  }
  const endDay = o.end && o.endTime ? endDateOf(o) : null;
  return {
    ...base,
    start: `${o.date}T${o.startTime}:00`,
    end: endDay && o.endTime ? `${endDay}T${o.endTime}:00` : null,
    allDay: false,
  };
}

/** Wall-clock end date of a timed occurrence (multi-day, or overnight past midnight). */
function endDateOf(o: Occurrence): ISODate {
  if (o.endDate !== o.date) return o.endDate;
  // Single-day item whose end time is not after its start ends the next day.
  return o.endTime! <= o.startTime! ? addDays(o.date, 1) : o.date;
}

export function prepEntry(p: PrepOccurrence, item: EntryItemInfo, done: CompletionLookup = new Map()): CalendarEntry {
  const ownBy = done.get(completionKey(item.id, p.prepStepId, p.occurrenceDate)) ?? null;
  const parentBy = done.get(completionKey(item.id, null, p.occurrenceDate)) ?? null;
  const doneBy = ownBy ?? parentBy;
  const checklist = p.offsetDays === 0;
  return {
    id: `${checklist ? "c" : "p"}:${p.prepStepId}:${p.occurrenceDate}`,
    kind: checklist ? "checklist" : "prep",
    itemId: item.id,
    occurrenceDate: p.occurrenceDate,
    title: checklist ? p.title : `Prep: ${p.title} (${item.title})`,
    itemTitle: item.title,
    repeats: item.repeats,
    start: p.date,
    end: addDays(p.date, 1),
    allDay: true,
    itemType: item.type,
    hatId: item.hatId,
    ownerId: item.ownerId,
    assignedTo: item.assignedTo,
    visibility: item.visibility,
    moved: false,
    parentDate: p.parentDate,
    prepStepId: p.prepStepId,
    done: doneBy !== null,
    doneBy,
    doneWithParent: ownBy === null && parentBy !== null,
    infoOnly: false,
  };
}

/** Entries that get their own spot on the calendar: not checklists, not prep of a done occurrence. */
export function onCalendar(e: CalendarEntry): boolean {
  return e.kind !== "checklist" && !e.doneWithParent;
}

const occKey = (itemId: string, occurrenceDate: string) => `${itemId}|${occurrenceDate}`;

/** Checklist entries grouped by their occurrence (key: itemId|occurrenceDate), in entered order. */
export function checklistsByOccurrence(entries: readonly CalendarEntry[]): Map<string, CalendarEntry[]> {
  const out = new Map<string, CalendarEntry[]>();
  for (const e of entries) {
    if (e.kind !== "checklist") continue;
    const k = occKey(e.itemId, e.occurrenceDate);
    out.set(k, [...(out.get(k) ?? []), e]);
  }
  return out;
}

export function checklistOf(map: ReadonlyMap<string, CalendarEntry[]>, e: Pick<CalendarEntry, "itemId" | "occurrenceDate">): CalendarEntry[] {
  return map.get(occKey(e.itemId, e.occurrenceDate)) ?? [];
}

export function buildEntries(
  occurrences: readonly Occurrence[],
  prep: readonly PrepOccurrence[],
  items: ReadonlyMap<string, EntryItemInfo>,
  done: CompletionLookup = new Map(),
): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  for (const o of occurrences) {
    const item = items.get(o.itemId);
    if (item) out.push(occurrenceEntry(o, item, done));
  }
  for (const p of prep) {
    const item = items.get(p.itemId);
    if (item) out.push(prepEntry(p, item, done));
  }
  return out;
}

// ── Filters ─────────────────────────────────────────────────────────────────

/** "all" | "mine" | "shared" | a member's user id. */
export type PersonFilter = string;

export interface CalendarFilters {
  /** Hat ids to hide. */
  hiddenHats: string[];
  /** Item types to hide. */
  hiddenTypes: ItemType[];
  /** Whether to show prep steps. */
  showPrep: boolean;
  /** Whether to show checked-off entries. */
  showDone: boolean;
  person: PersonFilter;
}

export const DEFAULT_FILTERS: CalendarFilters = { hiddenHats: [], hiddenTypes: [], showPrep: true, showDone: true, person: "all" };

/**
 * Person filter semantics:
 * - "mine": items I own or that are assigned to me
 * - "shared": shared items only
 * - <userId>: items that person owns or that are assigned to them
 */
export function matchesFilters(e: CalendarEntry, f: CalendarFilters, me: string): boolean {
  if (f.hiddenHats.includes(e.hatId)) return false;
  if (f.hiddenTypes.includes(e.itemType)) return false;
  if (!f.showPrep && e.kind === "prep") return false;
  if (!f.showDone && e.done) return false;
  switch (f.person) {
    case "all":
      return true;
    case "mine":
      return e.ownerId === me || e.assignedTo === me;
    case "shared":
      return e.visibility === "shared";
    default:
      return e.ownerId === f.person || e.assignedTo === f.person;
  }
}

// ── URL state ───────────────────────────────────────────────────────────────

export const CALENDAR_VIEWS = ["dayGridMonth", "timeGridWeek", "timeGridDay", "listWeek"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export function filtersToParams(f: CalendarFilters, params: URLSearchParams): void {
  const set = (k: string, v: string | null) => (v ? params.set(k, v) : params.delete(k));
  set("hideHats", f.hiddenHats.length ? f.hiddenHats.join(",") : null);
  set("hideTypes", f.hiddenTypes.length ? f.hiddenTypes.join(",") : null);
  set("prep", f.showPrep ? null : "0");
  set("done", f.showDone ? null : "0");
  set("who", f.person === "all" ? null : f.person);
}

export function filtersFromParams(p: { get(k: string): string | null }, validTypes: readonly ItemType[]): CalendarFilters {
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(Boolean);
  return {
    hiddenHats: list("hideHats"),
    hiddenTypes: list("hideTypes").filter((t): t is ItemType => validTypes.includes(t as ItemType)),
    showPrep: p.get("prep") !== "0",
    showDone: p.get("done") !== "0",
    person: p.get("who") || "all",
  };
}
