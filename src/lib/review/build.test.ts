import { describe, expect, it } from "vitest";
import { buildEntries, type CalendarEntry, type EntryItemInfo } from "@/lib/calendar/entries";
import { addDays } from "@/lib/dates/isoDate";
import { completionKey } from "@/lib/done/doneLog";
import { expandAll, type ExpandableItem, type PrepStep } from "@/lib/occurrences";
import { buildReview, heavyWeeks, toRow } from "./build";
import { reviewRange, type ReviewPeriod } from "./periods";

const TZ = "America/Chicago";
const TODAY = "2026-11-17"; // Tuesday

function item(p: Partial<ExpandableItem> & { id: string }): ExpandableItem {
  return { type: "event", status: "active", startDate: null, endDate: null, startTime: null, endTime: null, rrule: null, rruleUntil: null, ...p };
}
function info(i: ExpandableItem, title = i.id): EntryItemInfo {
  return { id: i.id, title, type: i.type, hatId: "home", ownerId: "me", assignedTo: null, visibility: "shared", repeats: i.rrule !== null };
}

const ITEMS = [
  item({ id: "meds", type: "recurring", startDate: "2026-10-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" }),
  item({ id: "standup", type: "recurring", startDate: "2026-11-02", startTime: "09:00", endTime: "09:15", rrule: "FREQ=WEEKLY;BYDAY=MO,WE,FR" }),
  item({ id: "dentist", startDate: "2026-11-19", startTime: "14:00", endTime: "15:00" }),
  item({ id: "renewal", type: "deadline", startDate: "2026-12-10" }),
  item({ id: "trip", startDate: "2026-12-04", endDate: "2026-12-06" }),
  item({ id: "missed", startDate: "2026-11-12" }),
  item({ id: "oldmiss", startDate: "2026-09-01" }),
];
const PREP: PrepStep[] = [
  { id: "quotes", itemId: "renewal", title: "Shop quotes", offsetDays: 21 }, // Nov 19
  { id: "reorder", itemId: "meds", title: "Reorder", offsetDays: 5 },
];

function entries(period: ReviewPeriod, done: Map<string, string> = new Map()): { list: CalendarEntry[]; range: ReturnType<typeof reviewRange> } {
  const range = reviewRange(period, TODAY);
  const load = { start: addDays(TODAY, -30) < range.start ? addDays(TODAY, -30) : range.start, end: range.end };
  const { occurrences, prep } = expandAll(ITEMS, [], PREP, load, TZ);
  return { list: buildEntries(occurrences, prep, new Map(ITEMS.map((i) => [i.id, info(i)])), done), range };
}

describe("buildReview — week (short)", () => {
  const { list, range } = entries("week");
  const r = buildReview(list, range, TODAY);

  it("by day, all main occurrences, sorted all-day then by time", () => {
    expect(r.byDay.map((g) => [g.label, g.rows.map((x) => x.itemId)])).toEqual([
      ["Monday, Nov 16", ["standup"]],
      ["Wednesday, Nov 18", ["standup"]],
      ["Thursday, Nov 19", ["dentist"]],
      ["Friday, Nov 20", ["standup"]],
    ]);
    expect(r.byDay[2]!.rows[0]).toMatchObject({ time: "14:00", title: "dentist" });
  });

  it("start now lists prep steps in the week", () => {
    expect(r.startNow.flatMap((g) => g.rows.map((x) => [x.title, x.date]))).toEqual([["Prep: Shop quotes (renewal)", "2026-11-19"]]);
  });

  it("needs attention: past + not done within 30 days; repeating items collapsed to their latest miss", () => {
    expect(r.needsAttention.map((x) => [x.itemId, x.date, x.alsoMissed])).toEqual([
      ["meds", "2026-10-27", 0], // its prep step "Reorder" (Nov 1 − 5 days)
      ["meds", "2026-11-01", 0],
      ["missed", "2026-11-12", 0],
      ["standup", "2026-11-16", 6], // Nov 2,4,6,9,11,13 collapsed into the latest (Nov 16)
    ]);
    expect(r.needsAttention.some((x) => x.itemId === "oldmiss")).toBe(false); // > 30 days ago
  });

  it("a prep step's misses collapse separately from its item's", () => {
    const rows = r.needsAttention.filter((x) => x.kind === "prep");
    expect(rows.map((x) => x.title)).toEqual(["Prep: Reorder (meds)"]); // Oct 27 (Nov 1 − 5)
  });

  it("long-period sections are empty", () => {
    expect([r.deadlines, r.events, r.recurring, r.heavyWeeks]).toEqual([[], [], [], []]);
  });
});

describe("buildReview — done handling", () => {
  it("done items leave Needs attention but stay listed and counted", () => {
    const { list, range } = entries("week", new Map([["missed||2026-11-12", "me"], ["standup||2026-11-16", "her"]]));
    const r = buildReview(list, range, TODAY);
    expect(r.needsAttention.some((x) => x.itemId === "missed")).toBe(false);
    expect(r.needsAttention.some((x) => x.itemId === "standup" && x.date === "2026-11-16")).toBe(false);
    expect(r.byDay[0]!.rows[0]).toMatchObject({ itemId: "standup", done: true, doneBy: "her" });
    expect(r.doneInPeriod).toBe(1);
  });
});

describe("buildReview — info-only items (holidays)", () => {
  const holiday = item({ id: "veterans", startDate: "2026-11-11" });
  const thanksgiving = item({ id: "thanksgiving", type: "recurring", startDate: "2026-11-26", rrule: "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH" });
  const prep: PrepStep[] = [{ id: "turkey", itemId: "thanksgiving", title: "Order turkey", offsetDays: 14 }]; // Nov 12
  const all = [holiday, thanksgiving];
  const infos = new Map(all.map((i) => [i.id, { ...info(i), infoOnly: true }]));
  const range = reviewRange("month", TODAY);
  const { occurrences, prep: p } = expandAll(all, [], prep, range, TZ);
  const list = buildEntries(occurrences, p, infos);

  it("main occurrences are info-only; prep steps are not", () => {
    expect(list.find((e) => e.itemId === "veterans")?.infoOnly).toBe(true);
    expect(list.find((e) => e.kind === "prep")?.infoOnly).toBe(false);
  });

  it("a past info-only date is never 'needs attention', but its missed prep step is", () => {
    const r = buildReview(list, range, TODAY);
    expect(r.needsAttention.map((x) => x.title)).toEqual(["Prep: Order turkey (thanksgiving)"]);
  });

  it("info-only dates don't make a week heavy", () => {
    const rows = list.map(toRow).map((r) => ({ ...r, infoOnly: true, kind: "occurrence" as const, itemType: "deadline" as const }));
    const many = [...rows, ...rows, ...rows, ...rows].map((r, i) => ({ ...r, key: `${r.key}${i}`, date: "2026-11-24", endDate: "2026-11-24" }));
    expect(heavyWeeks(many, { start: "2026-11-22", end: "2026-11-28" })).toEqual([]);
  });
});

describe("buildReview — next 30 days (long)", () => {
  const { list, range } = entries("next30");
  const r = buildReview(list, range, TODAY);

  it("repeating items summarized with counts and next date", () => {
    const standup = r.recurring.find((x) => x.itemId === "standup")!;
    expect(standup).toMatchObject({ count: 13, doneCount: 0, nextDate: "2026-11-18" });
    expect(r.recurring.find((x) => x.itemId === "meds")).toMatchObject({ count: 1, nextDate: "2026-12-01" });
  });

  it("deadlines and events grouped by week; the 3-day trip appears once", () => {
    expect(r.deadlines.map((g) => [g.label, g.rows.map((x) => x.itemId)])).toEqual([["Week of Dec 6", ["renewal"]]]);
    expect(r.events.map((g) => [g.label, g.rows.map((x) => x.itemId)])).toEqual([
      ["Week of Nov 15", ["dentist"]],
      ["Week of Nov 29", ["trip"]],
    ]);
  });

  it("start now excludes repeating items' prep (they're summarized)", () => {
    const titles = r.startNow.flatMap((g) => g.rows.map((x) => x.title));
    expect(titles).toEqual(["Prep: Shop quotes (renewal)"]);
  });

  it("past and future periods have no Needs attention", () => {
    expect(buildReview(list, reviewRange("month", TODAY, "2026-09-15"), TODAY).needsAttention).toEqual([]);
    expect(buildReview(list, reviewRange("month", TODAY, "2026-12-15"), TODAY).needsAttention).toEqual([]);
  });
});

describe("heavyWeeks", () => {
  const range = { start: "2026-12-06", end: "2026-12-12" };
  const mk = (id: string, type: "event" | "deadline", start: string, end?: string) =>
    toRow({
      id: `o:${id}`, kind: "occurrence", itemId: id, occurrenceDate: start, title: id, itemTitle: id, repeats: false,
      start, end: addDays(end ?? start, 1), allDay: true, itemType: type, hatId: "h", ownerId: "me", assignedTo: null,
      visibility: "shared", moved: false, prepStepId: null, done: false, doneBy: null, doneWithParent: false, infoOnly: false,
    });

  it("flags many items, 3+ deadlines, and a trip overlapping 2+ events/deadlines", () => {
    const rows = [
      mk("trip", "event", "2026-12-07", "2026-12-09"),
      mk("d1", "deadline", "2026-12-08"),
      mk("d2", "deadline", "2026-12-09"),
      mk("d3", "deadline", "2026-12-11"),
    ];
    expect(heavyWeeks(rows, range)).toEqual([
      { start: "2026-12-06", end: "2026-12-12", count: 4, reasons: ["3 deadlines", "trip overlaps 2 other events/deadlines"] },
    ]);
  });

  it("flags 8+ things in a week; quiet weeks aren't flagged", () => {
    const busy = Array.from({ length: 8 }, (_, i) => mk(`e${i}`, "event", addDays("2026-12-06", i % 7)));
    expect(heavyWeeks(busy, range)[0]!.reasons).toEqual(["8 things scheduled"]);
    expect(heavyWeeks(busy.slice(0, 7), range)).toEqual([]);
  });
});

describe("buildReview — checklists and done parents", () => {
  // Financial check-in on the last day of each month, with a same-day checklist and a prep step.
  const fin = item({ id: "fin", type: "recurring", startDate: "2026-10-31", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" });
  const holiday = item({ id: "hol", startDate: "2026-11-10" });
  const steps: PrepStep[] = [
    { id: "charges", itemId: "fin", title: "Check bank charges", offsetDays: 0 },
    { id: "savings", itemId: "fin", title: "Check savings", offsetDays: 0 },
    { id: "budget", itemId: "fin", title: "Draft budget", offsetDays: 2 },
    { id: "lights", itemId: "hol", title: "Take down lights", offsetDays: 0 },
  ];
  const build = (today: string, period: ReviewPeriod, done: Map<string, string>) => {
    const range = reviewRange(period, today);
    const { occurrences, prep } = expandAll([fin, holiday], [], steps, { start: addDays(today, -30), end: range.end }, TZ);
    const infos = new Map([
      ["fin", info(fin, "Financial check-in")],
      ["hol", { ...info(holiday, "Holiday"), infoOnly: true }],
    ]);
    return buildReview(buildEntries(occurrences, prep, infos, done), range, today);
  };

  it("nests the checklist under its occurrence instead of listing it", () => {
    const r = build("2026-11-30", "today", new Map([[completionKey("fin", "charges", "2026-11-30"), "me"]]));
    const [row] = r.byDay.flatMap((g) => g.rows);
    expect(row).toMatchObject({ itemId: "fin", kind: "occurrence" });
    expect(row!.checklist.map((c) => [c.title, c.done])).toEqual([
      ["Check bank charges", true],
      ["Check savings", false],
    ]);
    expect(r.startNow.flatMap((g) => g.rows)).toEqual([]);
    expect(r.total).toBe(1);
  });

  it("a done occurrence makes its checklist and prep steps done (with parent)", () => {
    const r = build("2026-11-28", "week", new Map([[completionKey("fin", null, "2026-11-30"), "her"]]));
    const prep = r.startNow.flatMap((g) => g.rows);
    expect(prep.map((p) => [p.prepStepId, p.done, p.doneWithParent, p.doneBy])).toEqual([["budget", true, true, "her"]]);
    const day = build("2026-11-30", "today", new Map([[completionKey("fin", null, "2026-11-30"), "her"]]));
    const row = day.byDay.flatMap((g) => g.rows).find((x) => x.itemId === "fin")!;
    expect(row.checklist).toHaveLength(2);
    expect(row.checklist.every((c) => c.done && c.doneWithParent)).toBe(true);
  });

  it("needs attention: a past date with an open checklist, even when the item is info only", () => {
    const r = build("2026-11-12", "today", new Map());
    expect(r.needsAttention.map((x) => [x.itemId, x.kind, x.checklist.length])).toEqual([
      ["fin", "prep", 0], // Draft budget, Oct 29
      ["fin", "occurrence", 2], // Oct 31
      ["hol", "occurrence", 1], // info only, but "Take down lights" is open
    ]);
    const allChecked = new Map([
      [completionKey("hol", "lights", "2026-11-10"), "me"],
      [completionKey("fin", null, "2026-10-31"), "me"],
      [completionKey("fin", null, "2026-11-30"), "me"],
    ]);
    expect(build("2026-11-12", "today", allChecked).needsAttention.map((x) => x.itemId)).toEqual([]);
  });
});
