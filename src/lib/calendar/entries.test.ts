import { describe, expect, it } from "vitest";
import { completionKey } from "@/lib/done/doneLog";
import { expandAll, type ExpandableItem } from "@/lib/occurrences";
import {
  DEFAULT_FILTERS,
  buildEntries,
  filtersFromParams,
  filtersToParams,
  checklistOf,
  checklistsByOccurrence,
  matchesFilters,
  onCalendar,
  type CalendarEntry,
  type EntryItemInfo,
} from "./entries";

const TZ = "America/Chicago";
const ME = "me";
const HER = "her";

function item(p: Partial<ExpandableItem> & { id: string }): ExpandableItem {
  return { type: "event", status: "active", startDate: null, endDate: null, startTime: null, endTime: null, rrule: null, rruleUntil: null, ...p };
}
function info(id: string, p: Partial<EntryItemInfo> = {}): EntryItemInfo {
  return { id, title: id, type: "event", hatId: "home", ownerId: ME, assignedTo: null, visibility: "private", repeats: false, ...p };
}

/** F1 "done when": monthly recurring, deadline + 2 prep steps, timed event, 3-day trip, across the Nov 1, 2026 DST change. */
function scenario(range = { start: "2026-10-25", end: "2026-11-07" }, done: Map<string, string> = new Map()) {
  const items = [
    item({ id: "meds", type: "recurring", startDate: "2026-10-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" }),
    item({ id: "renewal", type: "deadline", startDate: "2026-11-05" }),
    item({ id: "dentist", startDate: "2026-11-02", startTime: "14:00", endTime: "15:00" }),
    item({ id: "trip", startDate: "2026-10-30", endDate: "2026-11-01" }),
    item({ id: "drive", startDate: "2026-10-31", endDate: "2026-11-01", startTime: "08:00", endTime: "17:00" }),
  ];
  const infos = new Map<string, EntryItemInfo>([
    ["meds", info("meds", { type: "recurring", hatId: "pets", visibility: "shared", repeats: true })],
    ["renewal", info("renewal", { type: "deadline", ownerId: HER, visibility: "shared" })],
    ["dentist", info("dentist", { hatId: "health" })],
    ["trip", info("trip", { visibility: "shared", assignedTo: HER })],
    ["drive", info("drive")],
  ]);
  const prep = [
    { id: "quotes", itemId: "renewal", title: "Shop quotes", offsetDays: 10 },
    { id: "decide", itemId: "renewal", title: "Decide", offsetDays: 3 },
  ];
  const { occurrences, prep: prepOcc } = expandAll(items, [], prep, range, TZ);
  return buildEntries(occurrences, prepOcc, infos, done);
}

const byId = (es: CalendarEntry[], id: string) => es.find((e) => e.id === id)!;

describe("buildEntries — F1 scenario across DST", () => {
  const es = scenario();

  it("monthly recurring renders on the 1st as all-day", () => {
    expect(byId(es, "o:meds:2026-11-01")).toMatchObject({ start: "2026-11-01", end: "2026-11-02", allDay: true, kind: "occurrence", repeats: true });
  });

  it("deadline renders as 'Due:' all-day, with two prep entries", () => {
    expect(byId(es, "o:renewal:2026-11-05")).toMatchObject({ title: "Due: renewal", itemTitle: "renewal", start: "2026-11-05", allDay: true });
    expect(byId(es, "p:quotes:2026-11-05")).toMatchObject({ kind: "prep", start: "2026-10-26", end: "2026-10-27", parentDate: "2026-11-05", title: "Prep: Shop quotes (renewal)" });
    expect(byId(es, "p:decide:2026-11-05")).toMatchObject({ start: "2026-11-02" });
  });

  it("timed event keeps its wall-clock time after the DST change", () => {
    expect(byId(es, "o:dentist:2026-11-02")).toMatchObject({ start: "2026-11-02T14:00:00", end: "2026-11-02T15:00:00", allDay: false });
  });

  it("3-day all-day trip spans with an exclusive end", () => {
    expect(byId(es, "o:trip:2026-10-30")).toMatchObject({ start: "2026-10-30", end: "2026-11-02", allDay: true });
  });

  it("timed multi-day event spans first-day start to last-day end", () => {
    expect(byId(es, "o:drive:2026-10-31")).toMatchObject({ start: "2026-10-31T08:00:00", end: "2026-11-01T17:00:00", allDay: false });
  });

  it("entry ids are unique", () => {
    expect(new Set(es.map((e) => e.id)).size).toBe(es.length);
  });
});

describe("buildEntries — edge cases", () => {
  it("overnight event ends the next day; timed event without end time has null end", () => {
    const items = [
      item({ id: "late", startDate: "2026-11-12", startTime: "22:00", endTime: "01:00" }),
      item({ id: "open", startDate: "2026-11-12", startTime: "09:30" }),
    ];
    const { occurrences } = expandAll(items, [], [], { start: "2026-11-12", end: "2026-11-12" }, TZ);
    const es = buildEntries(occurrences, [], new Map([["late", info("late")], ["open", info("open")]]));
    expect(byId(es, "o:late:2026-11-12")).toMatchObject({ start: "2026-11-12T22:00:00", end: "2026-11-13T01:00:00" });
    expect(byId(es, "o:open:2026-11-12")).toMatchObject({ start: "2026-11-12T09:30:00", end: null });
  });

  it("moved occurrences keep the original date as the key", () => {
    const items = [item({ id: "m", type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" })];
    const { occurrences } = expandAll(items, [{ itemId: "m", occurrenceDate: "2026-12-01", action: "move", newDate: "2026-12-03", newTime: null }], [], { start: "2026-12-01", end: "2026-12-31" }, TZ);
    const es = buildEntries(occurrences, [], new Map([["m", info("m", { type: "recurring" })]]));
    expect(es[0]).toMatchObject({ id: "o:m:2026-12-01", occurrenceDate: "2026-12-01", start: "2026-12-03", moved: true });
  });

  it("skips occurrences whose item info is missing", () => {
    const { occurrences } = expandAll([item({ id: "x", startDate: "2026-11-12" })], [], [], { start: "2026-11-12", end: "2026-11-12" }, TZ);
    expect(buildEntries(occurrences, [], new Map())).toEqual([]);
  });
});

describe("matchesFilters", () => {
  const es = scenario();
  const ids = (f: Partial<typeof DEFAULT_FILTERS>) =>
    es.filter((e) => matchesFilters(e, { ...DEFAULT_FILTERS, ...f }, ME)).map((e) => e.itemId).filter((v, i, a) => a.indexOf(v) === i).sort();

  it("defaults show everything", () => {
    expect(ids({})).toEqual(["dentist", "drive", "meds", "renewal", "trip"]);
  });
  it("hides hats and types", () => {
    expect(ids({ hiddenHats: ["pets", "health"] })).toEqual(["drive", "renewal", "trip"]);
    expect(ids({ hiddenTypes: ["deadline", "recurring"] })).toEqual(["dentist", "drive", "trip"]);
  });
  it("can hide prep steps", () => {
    expect(es.filter((e) => matchesFilters(e, { ...DEFAULT_FILTERS, showPrep: false }, ME)).some((e) => e.kind === "prep")).toBe(false);
  });
  it("person: mine = owned by or assigned to me; partner = owned by or assigned to her; shared", () => {
    expect(ids({ person: "mine" })).toEqual(["dentist", "drive", "meds", "trip"]);
    expect(ids({ person: HER })).toEqual(["renewal", "trip"]);
    expect(ids({ person: "shared" })).toEqual(["meds", "renewal", "trip"]);
  });
});

describe("filters ⇄ URL params", () => {
  it("round-trips and omits defaults", () => {
    const p = new URLSearchParams("v=timeGridWeek");
    filtersToParams(DEFAULT_FILTERS, p);
    expect(p.toString()).toBe("v=timeGridWeek");
    const f = { hiddenHats: ["a", "b"], hiddenTypes: ["goal" as const], showPrep: false, showDone: false, person: "mine" };
    filtersToParams(f, p);
    expect(filtersFromParams(p, ["event", "recurring", "deadline", "goal", "backlog"])).toEqual(f);
  });
  it("ignores unknown types", () => {
    expect(filtersFromParams(new URLSearchParams("hideTypes=bogus,event"), ["event"]).hiddenTypes).toEqual(["event"]);
  });
});

describe("done state", () => {
  const es = scenario(undefined, new Map([
    ["meds||2026-11-01", ME],
    ["renewal|quotes|2026-11-05", HER],
  ]));
  it("marks main and prep completions separately, with who did it", () => {
    expect(byId(es, "o:meds:2026-11-01")).toMatchObject({ done: true, doneBy: ME, prepStepId: null });
    expect(byId(es, "p:quotes:2026-11-05")).toMatchObject({ done: true, doneBy: HER, prepStepId: "quotes" });
    expect(byId(es, "p:decide:2026-11-05")).toMatchObject({ done: false, doneBy: null });
    expect(byId(es, "o:renewal:2026-11-05")).toMatchObject({ done: false });
  });
  it("showDone=false hides checked-off entries", () => {
    const visible = es.filter((e) => matchesFilters(e, { ...DEFAULT_FILTERS, showDone: false }, ME)).map((e) => e.id);
    expect(visible).not.toContain("o:meds:2026-11-01");
    expect(visible).not.toContain("p:quotes:2026-11-05");
    expect(visible).toContain("p:decide:2026-11-05");
  });
});

describe("checklists and done parents", () => {
  const fin = item({ id: "fin", type: "recurring", startDate: "2026-11-30", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" });
  const steps = [
    { id: "charges", itemId: "fin", title: "Check bank charges", offsetDays: 0 },
    { id: "savings", itemId: "fin", title: "Check savings", offsetDays: 0 },
    { id: "budget", itemId: "fin", title: "Draft budget", offsetDays: 2 },
  ];
  const done = new Map([
    [completionKey("fin", null, "2026-11-30"), HER], // November done by her
    [completionKey("fin", "savings", "2026-12-31"), ME], // December: one checklist item
  ]);
  const { occurrences, prep } = expandAll([fin], [], steps, { start: "2026-11-01", end: "2026-12-31" }, TZ);
  const es = buildEntries(occurrences, prep, new Map([["fin", info("fin", { type: "recurring", repeats: true })]]), done);

  it("offset-0 steps are checklist entries titled plainly", () => {
    expect(byId(es, "c:charges:2026-11-30")).toMatchObject({ kind: "checklist", title: "Check bank charges", start: "2026-11-30" });
    expect(byId(es, "p:budget:2026-11-30")).toMatchObject({ kind: "prep", title: "Prep: Draft budget (fin)" });
  });

  it("a done occurrence marks its prep and checklist done, keeping who did it", () => {
    expect(byId(es, "p:budget:2026-11-30")).toMatchObject({ done: true, doneBy: HER, doneWithParent: true });
    expect(byId(es, "c:charges:2026-11-30")).toMatchObject({ done: true, doneWithParent: true });
    expect(byId(es, "c:savings:2026-12-31")).toMatchObject({ done: true, doneBy: ME, doneWithParent: false });
    expect(byId(es, "c:charges:2026-12-31")).toMatchObject({ done: false, doneWithParent: false });
  });

  it("calendar shows neither checklists nor prep of done occurrences", () => {
    expect(es.filter(onCalendar).map((e) => e.id)).toEqual(["o:fin:2026-11-30", "o:fin:2026-12-31", "p:budget:2026-12-31"]);
  });

  it("groups checklists by occurrence in entered order", () => {
    const map = checklistsByOccurrence(es);
    expect(checklistOf(map, { itemId: "fin", occurrenceDate: "2026-12-31" }).map((c) => c.prepStepId)).toEqual(["charges", "savings"]);
    expect(checklistOf(map, { itemId: "other", occurrenceDate: "2026-12-31" })).toEqual([]);
  });
});
