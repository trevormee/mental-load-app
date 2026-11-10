import { describe, expect, it } from "vitest";
import { buildDoneLog, completionKey, dayOf, monthBounds, monthOf, recentMonths, type DoneRow } from "./doneLog";

const TZ = "America/Chicago";

function row(p: Partial<DoneRow> & { id: string; completedAt: string }): DoneRow {
  return { itemId: "i", prepStepId: null, occurrenceDate: null, completedBy: "me", note: null, itemTitle: "T", hatId: "home", prepTitle: null, ...p };
}

describe("completionKey", () => {
  it("distinguishes main, prep and backlog completions", () => {
    expect(completionKey("i", null, "2026-12-01")).toBe("i||2026-12-01");
    expect(completionKey("i", "p", "2026-12-01")).toBe("i|p|2026-12-01");
    expect(completionKey("i", null, null)).toBe("i||");
  });
});

describe("household-local month/day", () => {
  it("uses Chicago time, not UTC", () => {
    // 03:00Z on Dec 1 is 9 PM CST on Nov 30.
    expect(monthOf("2026-12-01T03:00:00Z", TZ)).toBe("2026-11");
    expect(dayOf("2026-12-01T03:00:00Z", TZ)).toBe("2026-11-30");
    expect(dayOf("2026-12-01T07:00:00Z", TZ)).toBe("2026-12-01");
  });

  it("month bounds follow DST offsets", () => {
    expect(monthBounds("2026-11", TZ)).toEqual({ start: "2026-11-01T05:00:00.000Z", end: "2026-12-01T06:00:00.000Z" });
    expect(monthBounds("2026-03", TZ)).toEqual({ start: "2026-03-01T06:00:00.000Z", end: "2026-04-01T05:00:00.000Z" });
    expect(monthBounds("2026-12", TZ).end).toBe("2027-01-01T06:00:00.000Z");
  });

  it("recentMonths crosses year boundaries", () => {
    expect(recentMonths("2027-02", 4)).toEqual(["2027-02", "2027-01", "2026-12", "2026-11"]);
  });
});

describe("buildDoneLog", () => {
  const rows = [
    row({ id: "a", completedAt: "2026-11-10T15:00:00Z", hatId: "pets" }),
    row({ id: "b", completedAt: "2026-11-10T20:00:00Z", completedBy: "her" }),
    row({ id: "c", completedAt: "2026-11-02T03:00:00Z" }), // Nov 1 local, 9 PM
    row({ id: "d", completedAt: "2026-12-01T03:00:00Z" }), // Nov 30 local
    row({ id: "e", completedAt: "2026-10-15T12:00:00Z", hatId: "pets" }),
  ];
  const months = recentMonths("2026-11", 3);

  it("groups the selected month by local day, newest first, with monthly counts", () => {
    const log = buildDoneLog(rows, { month: "2026-11", hatId: null, personId: null }, months, TZ);
    expect(log.days.map((d) => [d.day, d.rows.map((r) => r.id)])).toEqual([
      ["2026-11-30", ["d"]],
      ["2026-11-10", ["b", "a"]],
      ["2026-11-01", ["c"]],
    ]);
    expect(log.total).toBe(4);
    expect(log.counts).toEqual([
      { month: "2026-11", count: 4 },
      { month: "2026-10", count: 1 },
      { month: "2026-09", count: 0 },
    ]);
  });

  it("filters by hat and person (counts follow the filters)", () => {
    const pets = buildDoneLog(rows, { month: "2026-11", hatId: "pets", personId: null }, months, TZ);
    expect(pets.total).toBe(1);
    expect(pets.counts.map((c) => c.count)).toEqual([1, 1, 0]);
    const hers = buildDoneLog(rows, { month: "2026-11", hatId: null, personId: "her" }, months, TZ);
    expect(hers.days.flatMap((d) => d.rows.map((r) => r.id))).toEqual(["b"]);
  });
});
