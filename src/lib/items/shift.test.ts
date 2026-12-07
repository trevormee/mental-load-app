import { describe, expect, it } from "vitest";
import { planShift } from "./shift";

const base = { start_date: "2026-12-09", end_date: null, start_time: null, end_time: null };

describe("planShift (calendar drag of a one-off item)", () => {
  it("all-day: moves the date", () => {
    expect(planShift(base, "2026-12-12", null)).toEqual({
      ok: true,
      changes: { start_date: "2026-12-12", end_date: null, start_time: null, end_time: null },
    });
  });

  it("multi-day all-day trip keeps its length, across a month boundary", () => {
    const trip = { ...base, start_date: "2026-12-30", end_date: "2027-01-02" };
    expect(planShift(trip, "2027-01-05", null)).toMatchObject({ ok: true, changes: { start_date: "2027-01-05", end_date: "2027-01-08" } });
    expect(planShift(trip, "2026-12-27", null)).toMatchObject({ ok: true, changes: { start_date: "2026-12-27", end_date: "2026-12-30" } });
  });

  it("timed: new start time, same duration", () => {
    const dentist = { ...base, start_time: "14:00:00", end_time: "15:30:00" };
    expect(planShift(dentist, "2026-12-10", "09:15")).toEqual({
      ok: true,
      changes: { start_date: "2026-12-10", end_date: null, start_time: "09:15", end_time: "10:45" },
    });
  });

  it("timed in month view (no time in the drop): keeps its times", () => {
    const dentist = { ...base, start_time: "14:00", end_time: "15:00" };
    expect(planShift(dentist, "2026-12-11", null)).toMatchObject({ ok: true, changes: { start_date: "2026-12-11", start_time: "14:00", end_time: "15:00" } });
  });

  it("timed without an end time", () => {
    expect(planShift({ ...base, start_time: "18:00" }, "2026-12-09", "19:30")).toMatchObject({ ok: true, changes: { start_time: "19:30", end_time: null } });
  });

  it("refuses to push a single-day event past midnight", () => {
    const late = { ...base, start_time: "21:00", end_time: "23:00" };
    expect(planShift(late, "2026-12-09", "23:00")).toMatchObject({ ok: false });
  });

  it("multi-day timed: keeps duration; can become single-day when it fits", () => {
    const drive = { ...base, start_date: "2026-12-09", end_date: "2026-12-10", start_time: "22:00", end_time: "01:00" };
    expect(planShift(drive, "2026-12-12", "23:00")).toMatchObject({ ok: true, changes: { start_date: "2026-12-12", end_date: "2026-12-13", start_time: "23:00", end_time: "02:00" } });
    expect(planShift(drive, "2026-12-12", "19:00")).toMatchObject({ ok: true, changes: { start_date: "2026-12-12", end_date: null, start_time: "19:00", end_time: "22:00" } });
  });

  it("wall-clock across the DST change (Nov 1, 2026): 2 h stays 2 h on the clock", () => {
    const e = { ...base, start_date: "2026-10-25", start_time: "00:30", end_time: "02:30" };
    expect(planShift(e, "2026-11-01", "00:30")).toMatchObject({ ok: true, changes: { start_date: "2026-11-01", start_time: "00:30", end_time: "02:30" } });
  });
});
