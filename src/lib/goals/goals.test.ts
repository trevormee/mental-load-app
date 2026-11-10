import { describe, expect, it } from "vitest";
import {
  checkinDue,
  describeGoal,
  evaluateGoal,
  nextPeriodStart,
  periodLabel,
  periodStart,
  periodsBetween,
  recentPeriods,
  withUnit,
  type Goal,
} from "./goals";

describe("periods", () => {
  it("periodStart for each period (weeks start Sunday)", () => {
    expect(periodStart("2026-11-10", "weekly")).toBe("2026-11-08");
    expect(periodStart("2026-11-08", "weekly")).toBe("2026-11-08");
    expect(periodStart("2026-11-10", "monthly")).toBe("2026-11-01");
    expect(periodStart("2026-11-10", "quarterly")).toBe("2026-10-01");
    expect(periodStart("2026-02-28", "quarterly")).toBe("2026-01-01");
    expect(periodStart("2026-11-10", "yearly")).toBe("2026-01-01");
  });
  it("nextPeriodStart crosses year ends", () => {
    expect(nextPeriodStart("2026-12-01", "monthly")).toBe("2027-01-01");
    expect(nextPeriodStart("2026-10-01", "quarterly")).toBe("2027-01-01");
    expect(nextPeriodStart("2026-12-27", "weekly")).toBe("2027-01-03");
  });
  it("periodsBetween", () => {
    expect(periodsBetween("2026-11-01", "2027-02-01", "monthly")).toBe(3);
    expect(periodsBetween("2026-11-08", "2026-11-22", "weekly")).toBe(2);
    expect(periodsBetween("2026-01-01", "2026-10-01", "quarterly")).toBe(3);
    expect(periodsBetween("2025-01-01", "2026-01-01", "yearly")).toBe(1);
  });
  it("weeks across the DST change are still 7 days", () => {
    expect(periodsBetween("2026-10-25", "2026-11-08", "weekly")).toBe(2);
    expect(periodStart("2026-11-01", "weekly")).toBe("2026-11-01");
  });
  it("recentPeriods, newest first", () => {
    expect(recentPeriods("2026-11-10", "monthly", 3)).toEqual(["2026-11-01", "2026-10-01", "2026-09-01"]);
    expect(recentPeriods("2027-01-05", "quarterly", 2)).toEqual(["2027-01-01", "2026-10-01"]);
  });
  it("labels", () => {
    expect(periodLabel("2026-11-01", "monthly")).toBe("Nov 2026");
    expect(periodLabel("2026-10-01", "quarterly")).toBe("Q4 2026");
    expect(periodLabel("2026-11-08", "weekly")).toBe("Week of Nov 8, 2026");
    expect(periodLabel("2026-01-01", "yearly")).toBe("2026");
  });
});

describe("formatting", () => {
  it("units", () => {
    expect(withUnit(500, "$")).toBe("$500");
    expect(withUnit(-2.5, "lbs")).toBe("−2.5 lbs");
    expect(withUnit(1 / 3, "km")).toBe("0.33 km");
    expect(withUnit(12500.5, "$")).toBe("$12,500.5");
  });
  it("describeGoal", () => {
    expect(describeGoal({ targetValue: 4, unit: "lbs", direction: "decrease", period: "monthly", baselineValue: 190 })).toBe("Down 4 lbs per month");
    expect(describeGoal({ targetValue: 500, unit: "$", direction: "increase", period: "monthly", baselineValue: null })).toBe("Up $500 per month");
    expect(describeGoal({ targetValue: 2, unit: "lbs", direction: "maintain", period: "weekly", baselineValue: 175 })).toBe(
      "Stay within ±2 lbs of 175 lbs, checked each week",
    );
  });
});

describe("evaluateGoal", () => {
  const lose: Goal = { targetValue: 4, unit: "lbs", direction: "decrease", period: "monthly", baselineValue: 190 };

  it("decrease with baseline: change per period vs target", () => {
    const s = evaluateGoal(lose, [
      { periodStart: "2026-12-01", value: 183.5 },
      { periodStart: "2026-11-01", value: 186 },
      { periodStart: "2027-01-01", value: 179 },
    ]);
    expect(s.rows.map((r) => [r.periodStart, r.change, r.met, r.shortBy])).toEqual([
      ["2026-11-01", -4, true, 0],
      ["2026-12-01", -2.5, false, 1.5],
      ["2027-01-01", -4.5, true, 0],
    ]);
    expect(s).toMatchObject({ start: 190, latest: 179, totalChange: -11, periodsMet: 2, periodsEvaluated: 3 });
  });

  it("a missed period scales the target (2 months → 8 lbs)", () => {
    const s = evaluateGoal(lose, [
      { periodStart: "2026-11-01", value: 186 },
      { periodStart: "2027-01-01", value: 179 },
    ]);
    expect(s.rows[1]).toMatchObject({ change: -7, periods: 2, met: false, shortBy: 1 });
  });

  it("increase without baseline: first reading is the start, not evaluated", () => {
    const save: Goal = { targetValue: 500, unit: "$", direction: "increase", period: "monthly", baselineValue: null };
    const s = evaluateGoal(save, [
      { periodStart: "2026-11-01", value: 3000 },
      { periodStart: "2026-12-01", value: 3600 },
      { periodStart: "2027-01-01", value: 3900 },
    ]);
    expect(s.rows.map((r) => r.met)).toEqual([null, true, false]);
    expect(s.rows[2]!.shortBy).toBe(200);
    expect(s).toMatchObject({ start: 3000, totalChange: 900, periodsMet: 1, periodsEvaluated: 2 });
  });

  it("maintain: within ± target of the baseline", () => {
    const keep: Goal = { targetValue: 2, unit: "lbs", direction: "maintain", period: "weekly", baselineValue: 175 };
    const s = evaluateGoal(keep, [
      { periodStart: "2026-11-01", value: 176.5 },
      { periodStart: "2026-11-08", value: 177.5 },
      { periodStart: "2026-11-15", value: 173 },
    ]);
    expect(s.rows.map((r) => r.met)).toEqual([true, false, true]);
    expect(s.rows[1]!.shortBy).toBeCloseTo(0.5);
  });

  it("exactly on target counts as met (float-safe)", () => {
    const s = evaluateGoal({ ...lose, targetValue: 0.3, baselineValue: 0.3 }, [{ periodStart: "2026-11-01", value: 0 }]);
    expect(s.rows[0]!.met).toBe(true);
  });

  it("no check-ins", () => {
    expect(evaluateGoal(lose, [])).toMatchObject({ rows: [], start: 190, latest: null, totalChange: null, periodsEvaluated: 0 });
  });
});

describe("checkinDue", () => {
  it("due until the current period has a reading", () => {
    expect(checkinDue({ period: "monthly" }, [{ periodStart: "2026-10-01", value: 1 }], "2026-11-10")).toBe(true);
    expect(checkinDue({ period: "monthly" }, [{ periodStart: "2026-11-01", value: 1 }], "2026-11-10")).toBe(false);
  });
});
