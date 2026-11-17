import { describe, expect, it } from "vitest";
import { defaultPeriod, reviewRange, weeksIn } from "./periods";

const TODAY = "2026-11-17"; // Tuesday

describe("reviewRange: calendar-aligned", () => {
  it("today", () => {
    expect(reviewRange("today", TODAY)).toMatchObject({ start: TODAY, end: TODAY, title: "Tuesday, Nov 17, 2026", prev: "2026-11-16", next: "2026-11-18", current: true, long: false, lookback: { start: "2026-11-16", end: "2026-11-16" } });
  });
  it("week is Sunday–Saturday; lookback is last week", () => {
    expect(reviewRange("week", TODAY)).toMatchObject({ start: "2026-11-15", end: "2026-11-21", title: "Week of Nov 15 – 21, 2026", lookback: { start: "2026-11-08", end: "2026-11-14" }, long: false });
  });
  it("week across a month and the DST week", () => {
    expect(reviewRange("week", "2026-11-01")).toMatchObject({ start: "2026-11-01", end: "2026-11-07" });
    expect(reviewRange("week", "2026-12-30")).toMatchObject({ start: "2026-12-27", end: "2027-01-02", title: "Week of Dec 27, 2026 – Jan 2, 2027" });
  });
  it("month, with prev/next anchors", () => {
    const r = reviewRange("month", TODAY);
    expect(r).toMatchObject({ start: "2026-11-01", end: "2026-11-30", title: "November 2026", prev: "2026-10-31", next: "2026-12-01", long: true, lookback: { start: "2026-10-01", end: "2026-10-31" } });
    expect(reviewRange("month", TODAY, r.next!)).toMatchObject({ start: "2026-12-01", end: "2026-12-31", current: false });
  });
  it("quarter and year", () => {
    expect(reviewRange("quarter", TODAY)).toMatchObject({ start: "2026-10-01", end: "2026-12-31", title: "Q4 2026 · Oct–Dec", lookback: { start: "2026-07-01", end: "2026-09-30" } });
    expect(reviewRange("year", TODAY)).toMatchObject({ start: "2026-01-01", end: "2026-12-31", title: "2026", lookback: { start: "2025-01-01", end: "2025-12-31" } });
    expect(reviewRange("quarter", TODAY, "2027-01-01")).toMatchObject({ start: "2027-01-01", end: "2027-03-31", title: "Q1 2027 · Jan–Mar" });
  });
});

describe("reviewRange: rolling", () => {
  it("next 30/60/90 days from today, no arrows", () => {
    expect(reviewRange("next30", TODAY)).toMatchObject({ start: TODAY, end: "2026-12-16", prev: null, next: null, current: true, long: true, lookback: { start: "2026-10-18", end: "2026-11-16" } });
    expect(reviewRange("next60", TODAY).end).toBe("2027-01-15");
    expect(reviewRange("next90", TODAY)).toMatchObject({ end: "2027-02-14", title: "Next 90 days · Nov 17, 2026 – Feb 14, 2027" });
  });
  it("ignores the anchor (always from today)", () => {
    expect(reviewRange("next30", TODAY, "2027-05-01").start).toBe(TODAY);
  });
});

describe("defaultPeriod", () => {
  it("matches the review ritual for the day", () => {
    expect(defaultPeriod("2027-01-01")).toBe("year");
    expect(defaultPeriod("2027-04-01")).toBe("quarter");
    expect(defaultPeriod("2026-12-01")).toBe("month");
    expect(defaultPeriod("2026-11-15")).toBe("week"); // Sunday
    expect(defaultPeriod(TODAY)).toBe("today");
  });
});

describe("weeksIn", () => {
  it("Sunday-start weeks overlapping the range", () => {
    expect(weeksIn({ start: "2026-11-01", end: "2026-11-30" }).map((w) => w.start)).toEqual(["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29"]);
  });
});
