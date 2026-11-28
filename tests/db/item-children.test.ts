import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createWorld, hatId, insertItem, ok, type World } from "./helpers";

let w: World;
let sharedId: string;
let privateId: string;
beforeAll(async () => {
  w = await createWorld();
  sharedId = (await insertItem(w.alice, { hat_id: await hatId(w.alice, "Home"), type: "recurring", rrule: "FREQ=MONTHLY" })).id;
  privateId = (await insertItem(w.alice, { hat_id: await hatId(w.alice, "Work"), type: "recurring", rrule: "FREQ=MONTHLY" })).id;
});
afterAll(cleanup);

describe("prep_steps", () => {
  it("partner can add to a shared item, not to a private one; outsider can't see any", async () => {
    ok(await w.bob.client.from("prep_steps").insert({ item_id: sharedId, title: "Buy filter", offset_days: 3 }));
    const priv = await w.bob.client.from("prep_steps").insert({ item_id: privateId, title: "x", offset_days: 3 });
    expect(priv.error?.code).toBe("42501");
    ok(await w.alice.client.from("prep_steps").insert({ item_id: privateId, title: "Mine", offset_days: 7 }));
    expect(ok(await w.bob.client.from("prep_steps").select("title"))).toEqual([{ title: "Buy filter" }]);
    expect(ok(await w.eve.client.from("prep_steps").select("id"))).toEqual([]);
  });

  it("offset_days can be 0 (same day) but not negative", async () => {
    ok(await w.alice.client.from("prep_steps").insert({ item_id: sharedId, title: "On the day", offset_days: 0 }));
    const res = await w.alice.client.from("prep_steps").insert({ item_id: sharedId, title: "x", offset_days: -1 });
    expect(res.error?.code).toBe("23514");
  });

  it("follow the parent when it becomes private", async () => {
    const it2 = await insertItem(w.alice, { hat_id: await hatId(w.alice, "Home") });
    ok(await w.alice.client.from("prep_steps").insert({ item_id: it2.id, title: "Soon hidden", offset_days: 1 }));
    expect(ok(await w.bob.client.from("prep_steps").select("id").eq("item_id", it2.id))).toHaveLength(1);
    ok(await w.alice.client.from("items").update({ visibility: "private" }).eq("id", it2.id));
    expect(ok(await w.bob.client.from("prep_steps").select("id").eq("item_id", it2.id))).toEqual([]);
  });
});

describe("occurrence_overrides", () => {
  it("partner can skip a shared occurrence; one override per occurrence", async () => {
    ok(await w.bob.client.from("occurrence_overrides").insert({ item_id: sharedId, occurrence_date: "2027-01-01", action: "skip" }));
    const dup = await w.alice.client.from("occurrence_overrides").insert({ item_id: sharedId, occurrence_date: "2027-01-01", action: "move", new_date: "2027-01-02" });
    expect(dup.error?.code).toBe("23505");
  });

  it("rejects malformed overrides", async () => {
    const skipWithDate = await w.alice.client.from("occurrence_overrides").insert({ item_id: sharedId, occurrence_date: "2027-02-01", action: "skip", new_date: "2027-02-02" });
    expect(skipWithDate.error?.code).toBe("23514");
    const emptyMove = await w.alice.client.from("occurrence_overrides").insert({ item_id: sharedId, occurrence_date: "2027-02-01", action: "move" });
    expect(emptyMove.error?.code).toBe("23514");
  });

  it("partner can't touch private items' overrides; outsider sees nothing", async () => {
    const res = await w.bob.client.from("occurrence_overrides").insert({ item_id: privateId, occurrence_date: "2027-01-01", action: "skip" });
    expect(res.error?.code).toBe("42501");
    expect(ok(await w.eve.client.from("occurrence_overrides").select("id"))).toEqual([]);
  });
});

describe("completions", () => {
  it("partner can check off a shared occurrence as themselves, not as someone else", async () => {
    ok(await w.bob.client.from("completions").insert({ item_id: sharedId, occurrence_date: "2026-12-01" }));
    const forged = await w.bob.client.from("completions").insert({ item_id: sharedId, occurrence_date: "2027-03-01", completed_by: w.alice.id });
    expect(forged.error?.code).toBe("42501");
    const row = ok(await w.alice.client.from("completions").select("completed_by").eq("occurrence_date", "2026-12-01").single());
    expect(row.completed_by).toBe(w.bob.id);
  });

  it("an occurrence can only be completed once — including null keys (backlog)", async () => {
    const dup = await w.alice.client.from("completions").insert({ item_id: sharedId, occurrence_date: "2026-12-01" });
    expect(dup.error?.code).toBe("23505");
    const backlog = await insertItem(w.alice, { hat_id: await hatId(w.alice, "Home"), type: "backlog", start_date: null });
    ok(await w.alice.client.from("completions").insert({ item_id: backlog.id }));
    const again = await w.alice.client.from("completions").insert({ item_id: backlog.id });
    expect(again.error?.code).toBe("23505");
  });

  it("prep-step and main completions for the same occurrence are separate", async () => {
    const step = ok(await w.alice.client.from("prep_steps").insert({ item_id: sharedId, title: "Prep", offset_days: 2 }).select().single());
    ok(await w.alice.client.from("completions").insert({ item_id: sharedId, prep_step_id: step.id, occurrence_date: "2026-12-01" }));
  });

  it("a prep step from another item is rejected", async () => {
    const other = ok(await w.alice.client.from("prep_steps").insert({ item_id: privateId, title: "Other", offset_days: 2 }).select().single());
    const res = await w.alice.client.from("completions").insert({ item_id: sharedId, prep_step_id: other.id, occurrence_date: "2027-04-01" });
    expect(res.error?.code).toBe("23503");
  });

  it("undo: partner can delete a shared completion; outsider can't see or delete", async () => {
    ok(await w.alice.client.from("completions").insert({ item_id: sharedId, occurrence_date: "2027-05-01" }));
    expect(ok(await w.eve.client.from("completions").delete().eq("item_id", sharedId).select())).toEqual([]);
    expect(ok(await w.bob.client.from("completions").delete().eq("item_id", sharedId).eq("occurrence_date", "2027-05-01").select())).toHaveLength(1);
  });

  it("partner can't complete a private item", async () => {
    const res = await w.bob.client.from("completions").insert({ item_id: privateId, occurrence_date: "2026-12-01" });
    expect(res.error?.code).toBe("42501");
  });
});

describe("goals & goal_checkins", () => {
  let goalId: string;
  let privateGoalId: string;
  beforeAll(async () => {
    goalId = (await insertItem(w.alice, { hat_id: await hatId(w.alice, "Home"), type: "goal", start_date: null, title: "Save $500/mo" })).id;
    privateGoalId = (await insertItem(w.alice, { hat_id: await hatId(w.alice, "Health"), type: "goal", start_date: null, title: "Lose 4 lbs/mo" })).id;
    ok(await w.alice.client.from("goals").insert({ item_id: goalId, target_value: 500, unit: "$", direction: "increase" }));
    ok(await w.alice.client.from("goals").insert({ item_id: privateGoalId, target_value: 4, unit: "lbs", direction: "decrease" }));
  });

  it("goal rows follow the parent item's visibility", async () => {
    expect(ok(await w.bob.client.from("goals").select("item_id"))).toEqual([{ item_id: goalId }]);
    expect(ok(await w.eve.client.from("goals").select("item_id"))).toEqual([]);
  });

  it("check-ins: one per period, created as self, hidden from outsiders", async () => {
    ok(await w.bob.client.from("goal_checkins").insert({ item_id: goalId, period_start: "2026-11-01", value: 450 }));
    const dup = await w.alice.client.from("goal_checkins").insert({ item_id: goalId, period_start: "2026-11-01", value: 1 });
    expect(dup.error?.code).toBe("23505");
    const forged = await w.bob.client.from("goal_checkins").insert({ item_id: goalId, period_start: "2026-12-01", value: 1, created_by: w.alice.id });
    expect(forged.error?.code).toBe("42501");
    const priv = await w.bob.client.from("goal_checkins").insert({ item_id: privateGoalId, period_start: "2026-11-01", value: 2 });
    expect(priv.error?.code).toBe("42501");
    expect(ok(await w.eve.client.from("goal_checkins").select("id"))).toEqual([]);
  });

  it("deleting the item cascades to goal and check-ins", async () => {
    ok(await w.alice.client.from("items").delete().eq("id", goalId));
    const left = ok(await admin().from("goal_checkins").select("id").eq("item_id", goalId));
    expect(left).toEqual([]);
  });
});
