import { describe, expect, it } from "vitest";
import { buildEntries, type EntryItemInfo } from "@/lib/calendar/entries";
import { addDays } from "@/lib/dates/isoDate";
import { expandAll, type ExpandableItem, type PrepStep } from "@/lib/occurrences";
import { buildDailyPush } from "./daily";

const TZ = "America/Chicago";
const TODAY = "2026-11-26"; // Thanksgiving
const ME = "me";
const HER = "her";

function item(p: Partial<ExpandableItem> & { id: string }): ExpandableItem {
  return { type: "event", status: "active", startDate: null, endDate: null, startTime: null, endTime: null, rrule: null, rruleUntil: null, ...p };
}

function entriesFor(items: ExpandableItem[], prep: PrepStep[] = [], extra: Record<string, Partial<EntryItemInfo>> = {}, done = new Map<string, string>()) {
  const { occurrences, prep: p } = expandAll(items, [], prep, { start: addDays(TODAY, -30), end: TODAY }, TZ);
  const infos = new Map(
    items.map((i) => [
      i.id,
      { id: i.id, title: i.id, type: i.type, hatId: "home", ownerId: ME, assignedTo: null, visibility: "shared" as const, repeats: i.rrule !== null, ...extra[i.id] },
    ]),
  );
  return buildEntries(occurrences, p, infos, done);
}

describe("buildDailyPush", () => {
  it("nothing today and nothing overdue → no notification", () => {
    expect(buildDailyPush(entriesFor([item({ id: "later", startDate: addDays(TODAY, 3) })]), TODAY, ME)).toBeNull();
  });

  it("lists today's items (times in 12h), prep steps, and an overdue count", () => {
    const es = entriesFor(
      [
        item({ id: "Dentist", startDate: TODAY, startTime: "14:00" }),
        item({ id: "Pay rent", type: "deadline", startDate: TODAY }),
        item({ id: "Party", startDate: addDays(TODAY, 2) }),
        item({ id: "Missed", startDate: addDays(TODAY, -2) }),
      ],
      [{ id: "p", itemId: "Party", title: "Buy snacks", offsetDays: 2 }],
    );
    expect(buildDailyPush(es, TODAY, ME)).toEqual({
      title: "Today: 3 things to do",
      body: "Due: Pay rent · Dentist 2 PM · Prep: Buy snacks (Party)\n1 past item needs attention",
      url: "/review",
      tag: `daily-${TODAY}`,
    });
  });

  it("info-only dates are mentioned but not counted as things to do", () => {
    const es = entriesFor([item({ id: "Thanksgiving", type: "recurring", startDate: "2026-11-26", rrule: "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH" })], [], {
      Thanksgiving: { infoOnly: true },
    });
    expect(buildDailyPush(es, TODAY, ME)).toMatchObject({ title: "Today", body: "Thanksgiving" });
  });

  it("skips done items and items assigned to someone else; prefixes hat icons", () => {
    const es = entriesFor(
      [item({ id: "Walk dog", startDate: TODAY }), item({ id: "Her task", startDate: TODAY }), item({ id: "Done", startDate: TODAY })],
      [],
      { "Her task": { assignedTo: HER }, "Walk dog": { hatId: "pets" } },
      new Map([[`Done||${TODAY}`, ME]]),
    );
    const msg = buildDailyPush(es, TODAY, ME, (h) => (h === "pets" ? "🐶 " : ""));
    expect(msg).toMatchObject({ title: "Today: 1 thing to do", body: "🐶 Walk dog" });
  });

  it("only overdue → a catch-up reminder", () => {
    expect(buildDailyPush(entriesFor([item({ id: "Missed", startDate: addDays(TODAY, -1) })]), TODAY, ME)).toMatchObject({
      title: "Catch up",
      body: "1 past item needs attention",
    });
  });

  it("long days are truncated with a +N more", () => {
    const many = Array.from({ length: 7 }, (_, i) => item({ id: `Task ${i + 1}`, startDate: TODAY }));
    const msg = buildDailyPush(entriesFor(many), TODAY, ME)!;
    expect(msg.title).toBe("Today: 7 things to do");
    expect(msg.body).toMatch(/ \+3 more$/);
  });

  it("shows checklist progress on today's item, not each step", () => {
    const es = entriesFor(
      [item({ id: "Financial check-in", startDate: TODAY })],
      [
        { id: "a", itemId: "Financial check-in", title: "Bank charges", offsetDays: 0 },
        { id: "b", itemId: "Financial check-in", title: "Savings", offsetDays: 0 },
      ],
      {},
      new Map([[`Financial check-in|a|${TODAY}`, ME]]),
    );
    expect(buildDailyPush(es, TODAY, ME)).toMatchObject({ title: "Today: 1 thing to do", body: "Financial check-in (1 of 2 to check)" });
  });
});
