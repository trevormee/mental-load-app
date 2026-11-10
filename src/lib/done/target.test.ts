import { describe, expect, it } from "vitest";
import type { ExpandableItem } from "@/lib/occurrences";
import { completionTargetError } from "./target";

const base: ExpandableItem = { id: "i", type: "event", status: "active", startDate: null, endDate: null, startTime: null, endTime: null, rrule: null, rruleUntil: null };

describe("completionTargetError", () => {
  const monthly = { ...base, type: "recurring" as const, startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" };
  it("accepts real occurrences (main or prep) and backlog without a date", () => {
    expect(completionTargetError(monthly, "2026-12-01", null)).toBeNull();
    expect(completionTargetError(monthly, "2026-12-01", "step")).toBeNull();
    expect(completionTargetError({ ...base, startDate: "2026-11-12" }, "2026-11-12", null)).toBeNull();
    expect(completionTargetError({ ...base, type: "backlog" }, null, null)).toBeNull();
  });
  it("rejects wrong dates, missing dates, skipped dates, goals and dated backlog", () => {
    expect(completionTargetError(monthly, "2026-12-02", null)).toMatch(/isn't part/);
    expect(completionTargetError(monthly, null, null)).toMatch(/Pick which date/);
    expect(completionTargetError(monthly, "nope", null)).toMatch(/Pick which date/);
    expect(completionTargetError(monthly, "2026-12-01", null, new Set(["2026-12-01"]))).toMatch(/skipped/);
    expect(completionTargetError({ ...base, type: "goal" }, null, null)).toMatch(/check-ins/);
    expect(completionTargetError({ ...base, type: "backlog" }, "2026-11-12", null)).toMatch(/without a date/);
  });
  it("archived items can still be checked off for past dates", () => {
    expect(completionTargetError({ ...monthly, status: "archived" }, "2026-12-01", null)).toBeNull();
  });
});
