import { describe, expect, it, vi } from "vitest";
import {
  isOccurrenceOf,
  expandAll,
  expandItem,
  expandPrepSteps,
  isValidRrule,
  type ExpandableItem,
  type OccurrenceOverride,
  type PrepStep,
} from "./index";

const TZ = "America/Chicago";

function item(p: Partial<ExpandableItem> & { id?: string }): ExpandableItem {
  return {
    id: "i1",
    type: "event",
    status: "active",
    startDate: null,
    endDate: null,
    startTime: null,
    endTime: null,
    rrule: null,
    rruleUntil: null,
    ...p,
  };
}
const range = (start: string, end: string) => ({ start, end });
const dates = (xs: { date: string }[]) => xs.map((x) => x.date);
const skip = (itemId: string, occurrenceDate: string): OccurrenceOverride => ({
  itemId,
  occurrenceDate,
  action: "skip",
  newDate: null,
  newTime: null,
});
const move = (itemId: string, occurrenceDate: string, newDate: string | null, newTime: string | null = null): OccurrenceOverride => ({
  itemId,
  occurrenceDate,
  action: "move",
  newDate,
  newTime,
});
const step = (id: string, offsetDays: number, itemId = "i1"): PrepStep => ({ id, itemId, title: id, offsetDays });

describe("RRULE expansion", () => {
  it("monthly on the 1st (flea & tick)", () => {
    const it1 = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    expect(dates(expandItem(it1, [], range("2027-01-01", "2027-06-30"), TZ))).toEqual([
      "2027-01-01", "2027-02-01", "2027-03-01", "2027-04-01", "2027-05-01", "2027-06-01",
    ]);
  });

  it("every 3 months (HVAC filter)", () => {
    const it1 = item({ type: "recurring", startDate: "2026-01-15", rrule: "FREQ=MONTHLY;INTERVAL=3" });
    expect(dates(expandItem(it1, [], range("2026-01-01", "2027-01-31"), TZ))).toEqual([
      "2026-01-15", "2026-04-15", "2026-07-15", "2026-10-15", "2027-01-15",
    ]);
  });

  it("yearly deadline (insurance renewal)", () => {
    const it1 = item({ type: "deadline", startDate: "2026-10-15", rrule: "FREQ=YEARLY" });
    expect(dates(expandItem(it1, [], range("2026-01-01", "2029-12-31"), TZ))).toEqual([
      "2026-10-15", "2027-10-15", "2028-10-15", "2029-10-15",
    ]);
  });

  it("weekly on Tue/Thu", () => {
    const it1 = item({ type: "recurring", startDate: "2026-11-03", rrule: "FREQ=WEEKLY;BYDAY=TU,TH" });
    expect(dates(expandItem(it1, [], range("2026-11-01", "2026-11-14"), TZ))).toEqual([
      "2026-11-03", "2026-11-05", "2026-11-10", "2026-11-12",
    ]);
  });

  it("BYMONTHDAY=31 skips short months (RFC 5545); BYMONTHDAY=-1 is the last day", () => {
    const d31 = item({ type: "recurring", startDate: "2028-01-31", rrule: "FREQ=MONTHLY;BYMONTHDAY=31" });
    expect(dates(expandItem(d31, [], range("2028-01-01", "2028-05-31"), TZ))).toEqual([
      "2028-01-31", "2028-03-31", "2028-05-31",
    ]);
    const last = item({ type: "recurring", startDate: "2028-01-31", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" });
    expect(dates(expandItem(last, [], range("2028-01-01", "2028-04-30"), TZ))).toEqual([
      "2028-01-31", "2028-02-29", "2028-03-31", "2028-04-30",
    ]);
  });

  it("never produces occurrences before the start date", () => {
    const it1 = item({ type: "recurring", startDate: "2026-11-15", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    expect(dates(expandItem(it1, [], range("2026-10-01", "2027-01-15"), TZ))).toEqual(["2026-12-01", "2027-01-01"]);
  });

  it("rrule_until is inclusive and wins over a later UNTIL", () => {
    const it1 = item({
      type: "recurring",
      startDate: "2026-11-01",
      rrule: "FREQ=MONTHLY;BYMONTHDAY=1;UNTIL=20271231T000000Z",
      rruleUntil: "2027-02-01",
    });
    expect(dates(expandItem(it1, [], range("2026-01-01", "2027-12-31"), TZ))).toEqual([
      "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01",
    ]);
  });

  it("honors COUNT", () => {
    const it1 = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=WEEKLY;COUNT=3" });
    expect(dates(expandItem(it1, [], range("2026-01-01", "2027-12-31"), TZ))).toEqual([
      "2026-11-01", "2026-11-08", "2026-11-15",
    ]);
  });

  it("range bounds are inclusive on both ends", () => {
    const it1 = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    expect(dates(expandItem(it1, [], range("2026-12-01", "2027-01-01"), TZ))).toEqual(["2026-12-01", "2027-01-01"]);
  });

  it("ignores an RRULE: prefix and any DTSTART/TZID (start_date is the anchor)", () => {
    const it1 = item({
      type: "recurring",
      startDate: "2026-11-02",
      rrule: "DTSTART;TZID=Asia/Tokyo:20200101T090000\nRRULE:FREQ=WEEKLY",
    });
    expect(dates(expandItem(it1, [], range("2026-11-01", "2026-11-16"), TZ))).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
  });

  it("validates rules", () => {
    expect(isValidRrule("FREQ=MONTHLY;BYMONTHDAY=1")).toBe(true);
    expect(isValidRrule("BYMONTHDAY=1")).toBe(false);
    expect(isValidRrule("FREQ=SOMETIMES")).toBe(false);
  });
});

describe("item types without occurrences", () => {
  it("goal, backlog, archived and undated items produce nothing", () => {
    const r = range("2026-01-01", "2027-12-31");
    expect(expandItem(item({ type: "goal", startDate: "2026-11-01" }), [], r, TZ)).toEqual([]);
    expect(expandItem(item({ type: "backlog" }), [], r, TZ)).toEqual([]);
    expect(expandItem(item({ startDate: "2026-11-01", status: "archived" }), [], r, TZ)).toEqual([]);
    expect(expandItem(item({ type: "deadline" }), [], r, TZ)).toEqual([]);
  });
});

describe("one-off events", () => {
  it("appears only when in range", () => {
    const it1 = item({ startDate: "2026-11-12", startTime: "14:00" });
    expect(expandItem(it1, [], range("2026-11-01", "2026-11-30"), TZ)).toHaveLength(1);
    expect(expandItem(it1, [], range("2026-11-13", "2026-11-30"), TZ)).toHaveLength(0);
  });

  it("all-day vs timed fields", () => {
    const [allDay] = expandItem(item({ startDate: "2026-11-12" }), [], range("2026-11-12", "2026-11-12"), TZ);
    expect(allDay).toMatchObject({ allDay: true, start: null, end: null, startTime: null, moved: false });
    const [timed] = expandItem(
      item({ startDate: "2026-11-12", startTime: "14:00:00", endTime: "15:30:00" }),
      [], range("2026-11-12", "2026-11-12"), TZ,
    );
    expect(timed).toMatchObject({ allDay: false, startTime: "14:00", endTime: "15:30" });
    expect(timed!.start!.toISOString()).toBe("2026-11-12T20:00:00.000Z");
    expect(timed!.end!.toISOString()).toBe("2026-11-12T21:30:00.000Z");
  });

  it("overnight event (22:00–01:00) ends the next day", () => {
    const [o] = expandItem(item({ startDate: "2026-11-12", startTime: "22:00", endTime: "01:00" }), [], range("2026-11-12", "2026-11-12"), TZ);
    expect(o!.end!.toISOString()).toBe("2026-11-13T07:00:00.000Z");
  });
});

describe("DST", () => {
  it("a weekly 9:00 event stays at 9:00 local across the Nov 1, 2026 fall-back", () => {
    const it1 = item({ type: "recurring", startDate: "2026-10-25", startTime: "09:00", endTime: "10:00", rrule: "FREQ=WEEKLY" });
    const occ = expandItem(it1, [], range("2026-10-25", "2026-11-08"), TZ);
    expect(occ.map((o) => o.startTime)).toEqual(["09:00", "09:00", "09:00"]);
    expect(occ.map((o) => o.start!.toISOString())).toEqual([
      "2026-10-25T14:00:00.000Z", // CDT
      "2026-11-01T15:00:00.000Z", // CST (transition day)
      "2026-11-08T15:00:00.000Z",
    ]);
  });

  it("a weekly 9:00 event stays at 9:00 local across the Mar 8, 2026 spring-forward", () => {
    const it1 = item({ type: "recurring", startDate: "2026-03-01", startTime: "09:00", rrule: "FREQ=WEEKLY" });
    const occ = expandItem(it1, [], range("2026-03-01", "2026-03-15"), TZ);
    expect(occ.map((o) => o.start!.toISOString())).toEqual([
      "2026-03-01T15:00:00.000Z",
      "2026-03-08T14:00:00.000Z",
      "2026-03-15T14:00:00.000Z",
    ]);
  });

  it("an all-day monthly item lands on the same calendar day across 2027 transitions", () => {
    const it1 = item({ type: "recurring", startDate: "2027-01-14", rrule: "FREQ=MONTHLY" });
    expect(dates(expandItem(it1, [], range("2027-03-01", "2027-11-30"), TZ))).toEqual([
      "2027-03-14", "2027-04-14", "2027-05-14", "2027-06-14", "2027-07-14",
      "2027-08-14", "2027-09-14", "2027-10-14", "2027-11-14",
    ]);
  });

  it("a timed 3-day trip spanning fall-back has the right instants and wall times", () => {
    const trip = item({ startDate: "2026-10-31", endDate: "2026-11-02", startTime: "08:00", endTime: "17:00" });
    const [o] = expandItem(trip, [], range("2026-11-01", "2026-11-30"), TZ);
    expect(o).toMatchObject({ date: "2026-10-31", endDate: "2026-11-02", startTime: "08:00", endTime: "17:00" });
    expect(o!.start!.toISOString()).toBe("2026-10-31T13:00:00.000Z"); // 08:00 CDT
    expect(o!.end!.toISOString()).toBe("2026-11-02T23:00:00.000Z"); // 17:00 CST
  });

  it("daily item at a nonexistent time (02:30 on spring-forward day) still occurs that day", () => {
    const it1 = item({ type: "recurring", startDate: "2026-03-07", startTime: "02:30", rrule: "FREQ=DAILY" });
    const occ = expandItem(it1, [], range("2026-03-07", "2026-03-09"), TZ);
    expect(dates(occ)).toEqual(["2026-03-07", "2026-03-08", "2026-03-09"]);
    expect(occ[1]!.start!.toISOString()).toBe("2026-03-08T08:30:00.000Z");
  });
});

describe("multi-day events (trips)", () => {
  const trip = item({ startDate: "2026-12-20", endDate: "2026-12-22" });

  it("is included when any day overlaps the range", () => {
    expect(expandItem(trip, [], range("2026-12-22", "2026-12-31"), TZ)).toHaveLength(1);
    expect(expandItem(trip, [], range("2026-12-01", "2026-12-20"), TZ)).toHaveLength(1);
    expect(expandItem(trip, [], range("2026-12-23", "2026-12-31"), TZ)).toHaveLength(0);
    expect(expandItem(trip, [], range("2026-12-01", "2026-12-19"), TZ)).toHaveLength(0);
  });

  it("recurring multi-day keeps its span", () => {
    const yearly = item({ ...trip, type: "recurring", rrule: "FREQ=YEARLY" });
    const occ = expandItem(yearly, [], range("2027-12-22", "2027-12-22"), TZ);
    expect(occ).toHaveLength(1);
    expect(occ[0]).toMatchObject({ occurrenceDate: "2027-12-20", date: "2027-12-20", endDate: "2027-12-22" });
  });
});

describe("occurrence overrides", () => {
  const monthly = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
  const r = range("2026-11-01", "2027-02-28");

  it("skip removes one occurrence", () => {
    expect(dates(expandItem(monthly, [skip("i1", "2026-12-01")], r, TZ))).toEqual(["2026-11-01", "2027-01-01", "2027-02-01"]);
  });

  it("move keeps the original date as the key", () => {
    const occ = expandItem(monthly, [move("i1", "2026-12-01", "2026-12-03")], r, TZ);
    expect(occ[1]).toMatchObject({ occurrenceDate: "2026-12-01", date: "2026-12-03", moved: true });
  });

  it("move into the range from outside it", () => {
    const occ = expandItem(monthly, [move("i1", "2027-03-01", "2027-02-27")], r, TZ);
    expect(occ.map((o) => [o.occurrenceDate, o.date])).toContainEqual(["2027-03-01", "2027-02-27"]);
  });

  it("move out of the range", () => {
    const occ = expandItem(monthly, [move("i1", "2027-02-01", "2027-03-05")], r, TZ);
    expect(dates(occ)).toEqual(["2026-11-01", "2026-12-01", "2027-01-01"]);
  });

  it("move can reorder occurrences; output stays sorted by effective date", () => {
    const occ = expandItem(monthly, [move("i1", "2026-11-01", "2026-12-15")], r, TZ);
    expect(dates(occ)).toEqual(["2026-12-01", "2026-12-15", "2027-01-01", "2027-02-01"]);
  });

  it("time-only move keeps the date and shifts the end time by the same duration", () => {
    const weekly = item({ type: "recurring", startDate: "2026-11-02", startTime: "09:00", endTime: "10:30", rrule: "FREQ=WEEKLY" });
    const [o] = expandItem(weekly, [move("i1", "2026-11-02", null, "13:00")], range("2026-11-02", "2026-11-02"), TZ);
    expect(o).toMatchObject({ date: "2026-11-02", startTime: "13:00", endTime: "14:30", moved: true });
    expect(o!.start!.toISOString()).toBe("2026-11-02T19:00:00.000Z");
  });

  it("ignores overrides for dates that aren't occurrences, and for other items", () => {
    const occ = expandItem(
      monthly,
      [skip("i2", "2026-12-01"), move("i1", "2026-12-15", "2027-01-20"), skip("i1", "2026-12-02")],
      r,
      TZ,
    );
    expect(dates(occ)).toEqual(["2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01"]);
  });

  it("moving a multi-day occurrence moves the whole span", () => {
    const trip = item({ type: "recurring", startDate: "2026-12-20", endDate: "2026-12-22", rrule: "FREQ=YEARLY" });
    const [o] = expandItem(trip, [move("i1", "2026-12-20", "2026-12-27")], range("2026-12-01", "2026-12-31"), TZ);
    expect(o).toMatchObject({ date: "2026-12-27", endDate: "2026-12-29" });
  });
});

describe("prep steps", () => {
  it("insurance renewal: shop quotes 42 days before, decide 14 days before", () => {
    const ins = item({ type: "deadline", startDate: "2027-10-15", rrule: "FREQ=YEARLY" });
    const prep = expandPrepSteps(ins, [step("shop", 42), step("decide", 14)], [], range("2027-09-01", "2027-10-31"), TZ);
    expect(prep.map((p) => [p.prepStepId, p.date, p.occurrenceDate])).toEqual([
      ["shop", "2027-09-03", "2027-10-15"],
      ["decide", "2027-10-01", "2027-10-15"],
    ]);
  });

  it("finds prep in range even when the parent is outside it", () => {
    const halloween = item({ startDate: "2026-10-31" });
    const prep = expandPrepSteps(halloween, [step("candy", 7)], [], range("2026-10-01", "2026-10-25"), TZ);
    expect(prep).toHaveLength(1);
    expect(prep[0]).toMatchObject({ date: "2026-10-24", parentDate: "2026-10-31" });
  });

  it("crosses a year boundary", () => {
    const exam = item({ type: "deadline", startDate: "2027-01-05" });
    const prep = expandPrepSteps(exam, [step("study", 10)], [], range("2026-12-01", "2026-12-31"), TZ);
    expect(dates(prep)).toEqual(["2026-12-26"]);
  });

  it("one prep occurrence per parent occurrence for recurring items", () => {
    const meds = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    const prep = expandPrepSteps(meds, [step("reorder", 5)], [], range("2026-11-20", "2027-01-31"), TZ);
    expect(prep.map((p) => [p.date, p.occurrenceDate])).toEqual([
      ["2026-11-26", "2026-12-01"],
      ["2026-12-27", "2027-01-01"],
      ["2027-01-27", "2027-02-01"],
    ]);
  });

  it("skipped occurrences have no prep; moved ones count back from the new date but keep the original key", () => {
    const meds = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" });
    const prep = expandPrepSteps(
      meds,
      [step("reorder", 5)],
      [skip("i1", "2026-12-01"), move("i1", "2027-01-01", "2027-01-10")],
      range("2026-11-20", "2027-01-31"),
      TZ,
    );
    expect(prep.map((p) => [p.date, p.occurrenceDate, p.parentDate])).toEqual([
      ["2027-01-05", "2027-01-01", "2027-01-10"],
      ["2027-01-27", "2027-02-01", "2027-02-01"],
    ]);
  });

  it("multi-day events count back from the start date", () => {
    const trip = item({ startDate: "2026-12-20", endDate: "2026-12-22" });
    expect(dates(expandPrepSteps(trip, [step("pack", 2)], [], range("2026-12-01", "2026-12-31"), TZ))).toEqual(["2026-12-18"]);
  });

  it("offset 0 is a same-day checklist, in entered order, following moves", () => {
    // Financial check-in on the last day of each month.
    const fin = item({ type: "recurring", startDate: "2026-11-30", rrule: "FREQ=MONTHLY;BYMONTHDAY=-1" });
    const steps = [step("charges", 0), step("savings", 0), step("budget", 3)];
    const prep = expandPrepSteps(fin, steps, [move("i1", "2026-12-31", "2027-01-02")], range("2026-11-01", "2027-01-31"), TZ);
    expect(prep.map((p) => [p.prepStepId, p.date, p.occurrenceDate])).toEqual([
      ["budget", "2026-11-27", "2026-11-30"],
      ["charges", "2026-11-30", "2026-11-30"],
      ["savings", "2026-11-30", "2026-11-30"],
      ["budget", "2026-12-30", "2026-12-31"],
      ["charges", "2027-01-02", "2026-12-31"],
      ["savings", "2027-01-02", "2026-12-31"],
      ["budget", "2027-01-28", "2027-01-31"],
      ["charges", "2027-01-31", "2027-01-31"],
      ["savings", "2027-01-31", "2027-01-31"],
    ]);
  });

  it("rejects negative or fractional offsets", () => {
    const e = item({ startDate: "2026-12-20" });
    expect(() => expandPrepSteps(e, [step("bad", -1)], [], range("2026-12-01", "2026-12-31"), TZ)).toThrow();
    expect(() => expandPrepSteps(e, [step("bad", 1.5)], [], range("2026-12-01", "2026-12-31"), TZ)).toThrow();
  });
});

describe("expandAll — F1 'done when' scenario across the Nov 1, 2026 DST change", () => {
  const items: ExpandableItem[] = [
    item({ id: "meds", type: "recurring", startDate: "2026-10-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" }),
    item({ id: "renewal", type: "deadline", startDate: "2026-11-05" }),
    item({ id: "dentist", startDate: "2026-11-02", startTime: "14:00", endTime: "15:00" }),
    item({ id: "trip", startDate: "2026-10-30", endDate: "2026-11-01" }),
  ];
  const prepSteps = [step("quotes", 10, "renewal"), step("decide", 3, "renewal")];

  it("renders all four with correct dates and instants", () => {
    const { occurrences, prep } = expandAll(items, [], prepSteps, range("2026-10-26", "2026-11-08"), TZ);
    expect(occurrences.map((o) => [o.itemId, o.date])).toEqual([
      ["trip", "2026-10-30"],
      ["meds", "2026-11-01"],
      ["dentist", "2026-11-02"],
      ["renewal", "2026-11-05"],
    ]);
    expect(occurrences.find((o) => o.itemId === "dentist")!.start!.toISOString()).toBe("2026-11-02T20:00:00.000Z");
    expect(occurrences.find((o) => o.itemId === "trip")!.endDate).toBe("2026-11-01");
    expect(prep.map((p) => [p.prepStepId, p.date])).toEqual([
      ["quotes", "2026-10-26"],
      ["decide", "2026-11-02"],
    ]);
  });

  it("reports a bad RRULE without dropping other items", () => {
    const onError = vi.fn();
    const bad = item({ id: "bad", type: "recurring", startDate: "2026-11-01", rrule: "NOPE" });
    const { occurrences } = expandAll([bad, ...items], [], [], range("2026-11-01", "2026-11-08"), TZ, onError);
    expect(onError).toHaveBeenCalledWith("bad", expect.anything());
    expect(occurrences.length).toBeGreaterThan(0);
  });
});

describe("isOccurrenceOf", () => {
  it("true only for real original occurrence dates", () => {
    const monthly = item({ type: "recurring", startDate: "2026-11-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1", rruleUntil: "2027-03-01" });
    expect(isOccurrenceOf(monthly, "2026-12-01")).toBe(true);
    expect(isOccurrenceOf(monthly, "2026-12-02")).toBe(false);
    expect(isOccurrenceOf(monthly, "2026-10-01")).toBe(false); // before start
    expect(isOccurrenceOf(monthly, "2027-04-01")).toBe(false); // after until
    expect(isOccurrenceOf(item({ startDate: "2026-11-12" }), "2026-11-12")).toBe(true);
    expect(isOccurrenceOf(item({ type: "backlog" }), "2026-11-12")).toBe(false);
  });
});
