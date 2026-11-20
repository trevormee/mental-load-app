import { describe, expect, it } from "vitest";
import { expandItem, type ExpandableItem } from "@/lib/occurrences";
import {
  defaultRecurrence,
  describeRecurrence,
  describeRrule,
  fromRrule,
  nthOfMonth,
  toRrule,
  weekdayOf,
  type Recurrence,
} from "./presets";

describe("weekdayOf / nthOfMonth", () => {
  it("computes from the calendar date (TZ-independent)", () => {
    expect(weekdayOf("2026-11-10")).toBe("TU");
    expect(weekdayOf("2026-11-08")).toBe("SU");
    expect(nthOfMonth("2026-11-10")).toBe(2); // 2nd Tuesday
    expect(nthOfMonth("2026-11-24")).toBe(4);
    expect(nthOfMonth("2026-12-29")).toBe(-1); // 5th Tuesday → "last"
  });
});

describe("toRrule ⇄ fromRrule", () => {
  const cases: [Recurrence, string][] = [
    [{ kind: "daily", interval: 1 }, "FREQ=DAILY"],
    [{ kind: "weekly", interval: 2, days: ["TH", "TU"] }, "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH"],
    [{ kind: "monthlyDay", interval: 1, day: 1 }, "FREQ=MONTHLY;BYMONTHDAY=1"],
    [{ kind: "monthlyDay", interval: 3, day: 15 }, "FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=15"],
    [{ kind: "monthlyDay", interval: 1, day: -1 }, "FREQ=MONTHLY;BYMONTHDAY=-1"],
    [{ kind: "monthlyWeekday", interval: 1, nth: 2, weekday: "TU" }, "FREQ=MONTHLY;BYDAY=2TU"],
    [{ kind: "monthlyWeekday", interval: 1, nth: -1, weekday: "FR" }, "FREQ=MONTHLY;BYDAY=-1FR"],
    [{ kind: "yearly", interval: 1 }, "FREQ=YEARLY"],
    [{ kind: "yearlyWeekday", interval: 1, month: 11, nth: 4, weekday: "TH" }, "FREQ=YEARLY;BYMONTH=11;BYDAY=4TH"],
    [{ kind: "yearlyWeekday", interval: 1, month: 5, nth: -1, weekday: "MO" }, "FREQ=YEARLY;BYMONTH=5;BYDAY=-1MO"],
  ];
  for (const [preset, rule] of cases) {
    it(`${rule}`, () => {
      expect(toRrule(preset)).toBe(rule);
      const back = fromRrule(rule);
      expect(back.kind).toBe(preset.kind);
      expect(toRrule(back)).toBe(rule);
    });
  }

  it("reads INTERVAL=1 and RRULE: prefixes as presets", () => {
    expect(fromRrule("RRULE:FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1")).toEqual({ kind: "monthlyDay", interval: 1, day: 1 });
  });

  it("anything else stays custom, unchanged", () => {
    for (const rule of [
      "FREQ=MONTHLY",
      "FREQ=MONTHLY;INTERVAL=3",
      "FREQ=DAILY;COUNT=3",
      "FREQ=YEARLY;BYMONTH=10;BYMONTHDAY=15",
      "FREQ=WEEKLY;BYDAY=MO;BYHOUR=9",
      "FREQ=MONTHLY;BYMONTHDAY=1,15",
      "FREQ=YEARLY;BYMONTH=11,12;BYDAY=4TH",
      "FREQ=YEARLY;BYMONTH=11;BYDAY=TH",
      "not a rule",
    ]) {
      expect(fromRrule(rule)).toEqual({ kind: "custom", rrule: rule });
    }
  });
});

describe("defaultRecurrence", () => {
  it("derives from the start date", () => {
    expect(defaultRecurrence("weekly", "2026-11-10")).toEqual({ kind: "weekly", interval: 1, days: ["TU"] });
    expect(defaultRecurrence("monthlyDay", "2026-11-10")).toEqual({ kind: "monthlyDay", interval: 1, day: 10 });
    expect(defaultRecurrence("monthlyWeekday", "2026-11-10")).toEqual({ kind: "monthlyWeekday", interval: 1, nth: 2, weekday: "TU" });
    // Thanksgiving 2026 is Nov 26, the 4th Thursday.
    expect(defaultRecurrence("yearlyWeekday", "2026-11-26")).toEqual({ kind: "yearlyWeekday", interval: 1, month: 11, nth: 4, weekday: "TH" });
  });
});

describe("describe", () => {
  it("reads naturally", () => {
    expect(describeRrule("FREQ=MONTHLY;BYMONTHDAY=1")).toBe("Monthly on the 1st");
    expect(describeRrule("FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=15")).toBe("Every 3 months on the 15th");
    expect(describeRrule("FREQ=MONTHLY;BYMONTHDAY=-1")).toBe("Monthly on the last day");
    expect(describeRrule("FREQ=MONTHLY;BYMONTHDAY=22")).toBe("Monthly on the 22nd");
    expect(describeRrule("FREQ=MONTHLY;BYMONTHDAY=11")).toBe("Monthly on the 11th");
    expect(describeRrule("FREQ=MONTHLY;BYDAY=2TU")).toBe("Monthly on the 2nd Tuesday");
    expect(describeRrule("FREQ=WEEKLY;BYDAY=TU,TH")).toBe("Weekly on Tuesday, Thursday");
    expect(describeRrule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR")).toBe("Every 2 weeks on Mon, Wed, Fri");
    expect(describeRrule("FREQ=YEARLY", "2027-10-15")).toBe("Yearly on Oct 15");
    expect(describeRecurrence({ kind: "daily", interval: 2 })).toBe("Every 2 days");
    expect(describeRrule("FREQ=MONTHLY;INTERVAL=3")).toBe("Every 3 months");
    expect(describeRrule("FREQ=YEARLY;BYMONTH=11;BYDAY=4TH")).toBe("Yearly on the 4th Thursday of November");
    expect(describeRrule("FREQ=YEARLY;BYMONTH=5;BYDAY=-1MO")).toBe("Yearly on the last Monday of May");
  });
});

describe("presets expand as described (via the occurrence engine)", () => {
  const item = (rrule: string, startDate: string): ExpandableItem => ({
    id: "x", type: "recurring", status: "active", startDate, endDate: null,
    startTime: null, endTime: null, rrule, rruleUntil: null,
  });
  const dates = (rrule: string, start: string, end: string) =>
    expandItem(item(rrule, start), [], { start, end }, "America/Chicago").map((o) => o.date);

  it("2nd Tuesday monthly", () => {
    expect(dates(toRrule({ kind: "monthlyWeekday", interval: 1, nth: 2, weekday: "TU" }), "2026-11-10", "2027-01-31"))
      .toEqual(["2026-11-10", "2026-12-08", "2027-01-12"]);
  });
  it("last Friday monthly", () => {
    expect(dates(toRrule({ kind: "monthlyWeekday", interval: 1, nth: -1, weekday: "FR" }), "2026-11-27", "2027-01-31"))
      .toEqual(["2026-11-27", "2026-12-25", "2027-01-29"]);
  });
  it("Thanksgiving: 4th Thursday of November, yearly", () => {
    expect(dates(toRrule({ kind: "yearlyWeekday", interval: 1, month: 11, nth: 4, weekday: "TH" }), "2026-11-26", "2030-12-31"))
      .toEqual(["2026-11-26", "2027-11-25", "2028-11-23", "2029-11-22", "2030-11-28"]);
  });
  it("Memorial Day: last Monday of May, yearly", () => {
    expect(dates(toRrule({ kind: "yearlyWeekday", interval: 1, month: 5, nth: -1, weekday: "MO" }), "2027-05-31", "2029-12-31"))
      .toEqual(["2027-05-31", "2028-05-29", "2029-05-28"]);
  });
  it("starting before the first match: only real matches", () => {
    expect(dates("FREQ=YEARLY;BYMONTH=11;BYDAY=4TH", "2026-01-05", "2027-12-31")).toEqual(["2026-11-26", "2027-11-25"]);
  });
});
