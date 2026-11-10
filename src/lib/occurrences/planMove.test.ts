import { describe, expect, it } from "vitest";
import { planMove } from "./planMove";

describe("planMove", () => {
  it("date-only move on an all-day item", () => {
    expect(planMove("2026-12-01", null, "2026-12-03", null)).toEqual({ kind: "move", newDate: "2026-12-03", newTime: null });
  });
  it("all-day items ignore a requested time", () => {
    expect(planMove("2026-12-01", null, "2026-12-01", "09:00")).toEqual({ kind: "reset" });
    expect(planMove("2026-12-01", null, "2026-12-02", "09:00")).toEqual({ kind: "move", newDate: "2026-12-02", newTime: null });
  });
  it("time-only move on a timed item", () => {
    expect(planMove("2026-12-01", "09:00:00", "2026-12-01", "13:30")).toEqual({ kind: "move", newDate: null, newTime: "13:30" });
  });
  it("date + time move", () => {
    expect(planMove("2026-12-01", "09:00", "2026-12-02", "10:00")).toEqual({ kind: "move", newDate: "2026-12-02", newTime: "10:00" });
  });
  it("same time is not stored", () => {
    expect(planMove("2026-12-01", "09:00", "2026-12-02", "09:00:00")).toEqual({ kind: "move", newDate: "2026-12-02", newTime: null });
    expect(planMove("2026-12-01", "09:00", "2026-12-02", null)).toEqual({ kind: "move", newDate: "2026-12-02", newTime: null });
  });
  it("back to the original date and time → reset", () => {
    expect(planMove("2026-12-01", "09:00", "2026-12-01", "09:00")).toEqual({ kind: "reset" });
    expect(planMove("2026-12-01", "09:00", "2026-12-01", null)).toEqual({ kind: "reset" });
  });
});
