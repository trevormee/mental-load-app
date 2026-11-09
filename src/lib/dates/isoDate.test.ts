import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  isISODate,
  isWallTime,
  normalizeTime,
  todayInTz,
  zonedInstant,
} from "./isoDate";

const TZ = "America/Chicago";

describe("isISODate / isWallTime", () => {
  it("accepts real dates and rejects impossible ones", () => {
    expect(isISODate("2028-02-29")).toBe(true);
    expect(isISODate("2027-02-29")).toBe(false);
    expect(isISODate("2026-02-30")).toBe(false);
    expect(isISODate("2026-1-05")).toBe(false);
  });
  it("accepts HH:MM and HH:MM:SS", () => {
    expect(isWallTime("09:00")).toBe(true);
    expect(isWallTime("23:59:59")).toBe(true);
    expect(isWallTime("24:00")).toBe(false);
    expect(normalizeTime("14:30:00")).toBe("14:30");
  });
});

describe("addDays / diffDays", () => {
  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-01-05", -10)).toBe("2026-12-26");
  });
  it("is unaffected by DST (whole days on both transition weekends)", () => {
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2026-10-31", 2)).toBe("2026-11-02");
    expect(diffDays("2026-03-07", "2026-03-09")).toBe(2);
    expect(diffDays("2026-10-31", "2026-11-02")).toBe(2);
    expect(diffDays("2026-11-02", "2026-10-31")).toBe(-2);
  });
});

describe("zonedInstant (America/Chicago)", () => {
  it("uses CST (-6) / CDT (-5) around the March 8, 2026 spring-forward", () => {
    expect(zonedInstant("2026-03-07", "09:00", TZ).toISOString()).toBe("2026-03-07T15:00:00.000Z");
    expect(zonedInstant("2026-03-09", "09:00", TZ).toISOString()).toBe("2026-03-09T14:00:00.000Z");
  });
  it("uses CDT / CST around the November 1, 2026 fall-back", () => {
    expect(zonedInstant("2026-10-31", "09:00", TZ).toISOString()).toBe("2026-10-31T14:00:00.000Z");
    expect(zonedInstant("2026-11-02", "09:00", TZ).toISOString()).toBe("2026-11-02T15:00:00.000Z");
  });
  it("handles 2027 transitions (Mar 14, Nov 7)", () => {
    expect(zonedInstant("2027-03-14", "12:00", TZ).toISOString()).toBe("2027-03-14T17:00:00.000Z");
    expect(zonedInstant("2027-11-07", "12:00", TZ).toISOString()).toBe("2027-11-07T18:00:00.000Z");
  });
  it("resolves the nonexistent 02:30 on spring-forward day to 03:30 CDT", () => {
    expect(zonedInstant("2026-03-08", "02:30", TZ).toISOString()).toBe("2026-03-08T08:30:00.000Z");
  });
  it("resolves the ambiguous 01:30 on fall-back day to a single instant", () => {
    const iso = zonedInstant("2026-11-01", "01:30", TZ).toISOString();
    // Either 01:30 CDT (06:30Z) or 01:30 CST (07:30Z) is acceptable; it must be one of them.
    expect(["2026-11-01T06:30:00.000Z", "2026-11-01T07:30:00.000Z"]).toContain(iso);
  });
});

describe("todayInTz", () => {
  it("uses the household's calendar date, not UTC's", () => {
    // 05:30Z on Nov 8 is 23:30 CST on Nov 7.
    expect(todayInTz(TZ, new Date("2026-11-08T05:30:00Z"))).toBe("2026-11-07");
    expect(todayInTz(TZ, new Date("2026-11-08T06:30:00Z"))).toBe("2026-11-08");
    // Cron at 11:00Z is the same local day year-round.
    expect(todayInTz(TZ, new Date("2026-07-01T11:00:00Z"))).toBe("2026-07-01");
    expect(todayInTz(TZ, new Date("2026-12-01T11:00:00Z"))).toBe("2026-12-01");
  });
});
