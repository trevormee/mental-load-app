import { describe, expect, it } from "vitest";
import { goalChart } from "./chart";
import { evaluateGoal, type Goal } from "./goals";

const label = (p: string) => p.slice(0, 7);

describe("goalChart", () => {
  const lose: Goal = { targetValue: 4, unit: "lbs", direction: "decrease", period: "monthly", baselineValue: 190 };

  it("start point + readings, with a target path that scales with periods", () => {
    const s = evaluateGoal(lose, [
      { periodStart: "2026-11-01", value: 186 },
      { periodStart: "2027-01-01", value: 179 }, // 2 periods later
    ]);
    const g = goalChart(lose, s, label)!;
    expect(g.points.map((p) => [p.label, p.value, p.expected, p.met])).toEqual([
      ["Start", 190, null, null],
      ["2026-11", 186, 186, true],
      ["2027-01", 179, 178, false],
    ]);
    // Lower values are drawn lower (larger y); x increases left to right.
    expect(g.points[0]!.y).toBeLessThan(g.points[2]!.y);
    expect(g.points[0]!.x).toBeLessThan(g.points[1]!.x);
    expect(g.band).toBeNull();
  });

  it("no baseline: first reading is the start point", () => {
    const save: Goal = { targetValue: 500, unit: "$", direction: "increase", period: "monthly", baselineValue: null };
    const g = goalChart(save, evaluateGoal(save, [{ periodStart: "2026-11-01", value: 3000 }, { periodStart: "2026-12-01", value: 3600 }]), label)!;
    expect(g.points.map((p) => [p.value, p.expected])).toEqual([[3000, null], [3600, 3500]]);
  });

  it("maintain draws a band around the baseline", () => {
    const keep: Goal = { targetValue: 2, unit: "lbs", direction: "maintain", period: "weekly", baselineValue: 175 };
    const g = goalChart(keep, evaluateGoal(keep, [{ periodStart: "2026-11-01", value: 176 }]), label)!;
    expect(g.band).not.toBeNull();
    expect(g.band!.yTop).toBeLessThan(g.band!.yBottom);
  });

  it("nothing to draw without readings", () => {
    expect(goalChart(lose, evaluateGoal(lose, []), label)).toBeNull();
  });

  it("flat readings still get a non-zero range", () => {
    const flat: Goal = { ...lose, baselineValue: null };
    const g = goalChart(flat, evaluateGoal(flat, [{ periodStart: "2026-11-01", value: 180 }]), label)!;
    expect(Number.isFinite(g.points[0]!.y)).toBe(true);
  });
});
