import { describe, expect, it } from "vitest";
import { describeOffset, describeWhen } from "./describe";
import { parseItemInput, toItemRow } from "./input";

const HAT = "11111111-1111-4111-8111-111111111111";
const base = { title: "Thing", hatId: HAT, visibility: "private" as const, prepSteps: [] };

function ok(raw: Record<string, unknown>) {
  const r = parseItemInput({ ...base, ...raw });
  if (!r.success) throw new Error(JSON.stringify(r.errors));
  return r.data;
}
function errs(raw: Record<string, unknown>) {
  const r = parseItemInput({ ...base, ...raw });
  if (r.success) throw new Error("expected failure");
  return r.errors;
}

describe("parseItemInput: normalization", () => {
  it("event: drops rrule, collapses same-day end date, normalizes times", () => {
    const v = ok({ type: "event", startDate: "2026-11-12", endDate: "2026-11-12", startTime: "14:00:00", endTime: "15:00", rrule: "FREQ=WEEKLY" });
    expect(v).toMatchObject({ startDate: "2026-11-12", endDate: null, startTime: "14:00", endTime: "15:00", rrule: null });
  });

  it("deadline: drops times; keeps optional yearly rrule + until", () => {
    const v = ok({ type: "deadline", startDate: "2027-10-15", startTime: "09:00", rrule: "FREQ=YEARLY", rruleUntil: "2030-10-15" });
    expect(v).toMatchObject({ startTime: null, endTime: null, rrule: "FREQ=YEARLY", rruleUntil: "2030-10-15" });
  });

  it("backlog/goal: drops dates, times, rrule and prep steps; backlog keeps priority", () => {
    const b = ok({ type: "backlog", startDate: "2026-11-12", rrule: "FREQ=WEEKLY", priority: 2, prepSteps: [{ title: "x", offsetDays: 1 }] });
    expect(b).toMatchObject({ startDate: null, rrule: null, priority: 2, prepSteps: [] });
    const g = ok({ type: "goal", priority: 2, startDate: "2026-11-12", goal: { targetValue: 1, unit: "x", direction: "increase", period: "monthly" } });
    expect(g).toMatchObject({ startDate: null, priority: null });
  });

  it("drops end time without a start time, and until without a rule", () => {
    const v = ok({ type: "event", startDate: "2026-11-12", endTime: "10:00", rruleUntil: "2027-01-01" });
    expect(v).toMatchObject({ endTime: null, rruleUntil: null });
  });

  it("trims title, blank notes → null, empty strings → null", () => {
    const v = ok({ type: "event", title: "  Dentist  ", notes: "   ", startDate: "2026-11-12", startTime: "" });
    expect(v).toMatchObject({ title: "Dentist", notes: null, startTime: null });
  });
});

describe("parseItemInput: validation", () => {
  it("requires a date for dated types", () => {
    expect(errs({ type: "event" }).startDate).toBe("Pick a date");
    expect(errs({ type: "deadline" }).startDate).toBe("Pick a due date");
  });
  it("requires a valid rule for recurring", () => {
    expect(errs({ type: "recurring", startDate: "2026-11-01" }).rrule).toBeDefined();
    expect(errs({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=SOMETIMES" }).rrule).toBe("That repeat rule isn't valid");
  });
  it("rejects bad dates and times", () => {
    expect(errs({ type: "event", startDate: "2026-02-30" }).startDate).toBe("Enter a valid date");
    expect(errs({ type: "event", startDate: "2026-11-12", startTime: "25:00" }).startTime).toBe("Enter a valid time");
  });
  it("rejects end before start, until before start, and end time ≤ start time on one day", () => {
    expect(errs({ type: "event", startDate: "2026-11-12", endDate: "2026-11-10" }).endDate).toBeDefined();
    expect(errs({ type: "recurring", startDate: "2026-11-12", rrule: "FREQ=WEEKLY", rruleUntil: "2026-11-01" }).rruleUntil).toBeDefined();
    expect(errs({ type: "event", startDate: "2026-11-12", startTime: "15:00", endTime: "14:00" }).endTime).toBeDefined();
  });
  it("allows a multi-day event whose last-day end time is earlier than the start time", () => {
    ok({ type: "event", startDate: "2026-12-20", endDate: "2026-12-22", startTime: "15:00", endTime: "10:00" });
  });
  it("validates title, hat and prep steps", () => {
    expect(errs({ type: "backlog", title: "  " }).title).toBe("Title is required");
    expect(errs({ type: "backlog", hatId: "nope" }).hatId).toBe("Pick a hat");
    expect(errs({ type: "event", startDate: "2026-11-12", prepSteps: [{ title: "x", offsetDays: -1 }] }).prepSteps).toBeDefined();
    expect(errs({ type: "event", startDate: "2026-11-12", prepSteps: [{ title: "x", offsetDays: 1.5 }] }).prepSteps).toBeDefined();
  });
  it("allows same-day (0 days before) prep steps", () => {
    expect(ok({ type: "recurring", startDate: "2026-11-30", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1", prepSteps: [{ title: "Check bank charges", offsetDays: 0 }] }).prepSteps).toEqual([
      { title: "Check bank charges", offsetDays: 0 },
    ]);
  });
});

describe("toItemRow", () => {
  it("maps to snake_case columns without owner/household", () => {
    const row = toItemRow(ok({ type: "event", startDate: "2026-11-12" }));
    expect(row).toMatchObject({ type: "event", hat_id: HAT, start_date: "2026-11-12", visibility: "private" });
    expect(row).not.toHaveProperty("owner_id");
    expect(row).not.toHaveProperty("household_id");
  });
});

describe("describeWhen / describeOffset", () => {
  const row = { type: "event", start_date: null, end_date: null, start_time: null, end_time: null, rrule: null, rrule_until: null, priority: null };
  it("summarizes each type", () => {
    expect(describeWhen({ ...row, start_date: "2026-11-12", start_time: "14:00:00", end_time: "15:30:00" })).toBe("Thu, Nov 12, 2026 · 2 PM–3:30 PM");
    expect(describeWhen({ ...row, start_date: "2026-11-12" })).toBe("Thu, Nov 12, 2026 · All day");
    expect(describeWhen({ ...row, start_date: "2026-12-20", end_date: "2026-12-22" })).toBe("Sun, Dec 20 – Tue, Dec 22, 2026");
    expect(describeWhen({ ...row, type: "recurring", start_date: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" })).toBe("Monthly on the 1st · from Nov 1, 2026");
    expect(describeWhen({ ...row, type: "deadline", start_date: "2027-10-15", rrule: "FREQ=YEARLY" })).toBe("Due Fri, Oct 15, 2027 · repeats yearly");
    expect(describeWhen({ ...row, type: "deadline", start_date: "2027-01-12", rrule: "FREQ=MONTHLY;BYDAY=2TU" })).toBe("Due Tue, Jan 12, 2027 · repeats monthly on the 2nd Tuesday");
    expect(describeWhen({ ...row, type: "backlog", priority: 1 })).toBe("Backlog · priority 1");
  });
  it("offsets read in weeks when exact", () => {
    expect(describeOffset(0)).toBe("on the day");
    expect(describeOffset(42)).toBe("6 weeks before");
    expect(describeOffset(7)).toBe("1 week before");
    expect(describeOffset(10)).toBe("10 days before");
    expect(describeOffset(1)).toBe("1 day before");
  });
});

describe("goal input", () => {
  const goal = { targetValue: 4, unit: "lbs", direction: "decrease", period: "monthly", baselineValue: 190, year: 2027 };
  it("keeps goal details for goal items only", () => {
    expect(ok({ type: "goal", goal }).goal).toEqual(goal);
    expect(ok({ type: "backlog", goal }).goal).toBeNull();
  });
  it("baseline and year are optional", () => {
    expect(ok({ type: "goal", goal: { ...goal, baselineValue: null, year: undefined } }).goal).toMatchObject({ baselineValue: null, year: null });
  });
  it("requires a positive target and a unit", () => {
    expect(errs({ type: "goal" }).goal).toBe("Set a target for this goal");
    expect(errs({ type: "goal", goal: { ...goal, targetValue: 0 } }).goal).toBe("Target must be more than 0");
    expect(errs({ type: "goal", goal: { ...goal, targetValue: Number.NaN } }).goal).toBe("Enter a target number");
    expect(errs({ type: "goal", goal: { ...goal, unit: " " } }).goal).toBe("Enter a unit, e.g. lbs or $");
  });
});
