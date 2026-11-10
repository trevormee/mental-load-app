import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createUser, createWorld, hatId, insertItem, joinHousehold, ok, type World } from "./helpers";

let w: World;
let hats: { home: string; work: string; pets: string };
beforeAll(async () => {
  w = await createWorld();
  hats = {
    home: await hatId(w.alice, "Home"),
    work: await hatId(w.alice, "Work"),
    pets: await hatId(w.alice, "Pets"),
  };
});
afterAll(cleanup);

describe("items: defaults", () => {
  it("visibility defaults from the hat (Home → shared, Work → private)", async () => {
    expect((await insertItem(w.alice, { hat_id: hats.home })).visibility).toBe("shared");
    expect((await insertItem(w.alice, { hat_id: hats.work })).visibility).toBe("private");
  });

  it("explicit visibility overrides the hat default", async () => {
    expect((await insertItem(w.alice, { hat_id: hats.home, visibility: "private" })).visibility).toBe("private");
  });

  it("owner_id and household_id default to the caller", async () => {
    const row = await insertItem(w.bob, { hat_id: hats.pets });
    expect(row).toMatchObject({ owner_id: w.bob.id, household_id: w.alice.householdId });
  });
});

describe("items: visibility", () => {
  let privateId: string;
  let sharedId: string;
  beforeAll(async () => {
    privateId = (await insertItem(w.alice, { hat_id: hats.work, title: "Alice private" })).id;
    sharedId = (await insertItem(w.alice, { hat_id: hats.home, title: "Alice shared" })).id;
  });

  it("owner sees both", async () => {
    const ids = ok(await w.alice.client.from("items").select("id").in("id", [privateId, sharedId]));
    expect(ids).toHaveLength(2);
  });

  it("partner sees shared, not private", async () => {
    const ids = ok(await w.bob.client.from("items").select("id").in("id", [privateId, sharedId]));
    expect(ids).toEqual([{ id: sharedId }]);
  });

  it("outsider sees neither", async () => {
    expect(ok(await w.eve.client.from("items").select("id").in("id", [privateId, sharedId]))).toEqual([]);
  });
});

describe("items: writes", () => {
  it("partner can edit a shared item but not a private one", async () => {
    const shared = await insertItem(w.alice, { hat_id: hats.home });
    const priv = await insertItem(w.alice, { hat_id: hats.work });
    const edited = ok(await w.bob.client.from("items").update({ title: "Edited by Bob" }).eq("id", shared.id).select());
    expect(edited).toHaveLength(1);
    expect(ok(await w.bob.client.from("items").update({ title: "x" }).eq("id", priv.id).select())).toEqual([]);
  });

  it("only the owner can delete, even a shared item", async () => {
    const shared = await insertItem(w.alice, { hat_id: hats.home });
    expect(ok(await w.bob.client.from("items").delete().eq("id", shared.id).select())).toEqual([]);
    expect(ok(await w.alice.client.from("items").delete().eq("id", shared.id).select())).toHaveLength(1);
  });

  it("only the owner can change visibility", async () => {
    const shared = await insertItem(w.alice, { hat_id: hats.home });
    const res = await w.bob.client.from("items").update({ visibility: "private" }).eq("id", shared.id);
    expect(res.error?.code).toBe("42501");
    ok(await w.alice.client.from("items").update({ visibility: "private" }).eq("id", shared.id));
  });

  it("owner and household can't be changed", async () => {
    const shared = await insertItem(w.alice, { hat_id: hats.home });
    const steal = await w.bob.client.from("items").update({ owner_id: w.bob.id }).eq("id", shared.id);
    expect(steal.error?.code).toBe("42501");
    const mine = await insertItem(w.alice, { hat_id: hats.work });
    const moveHouse = await w.alice.client.from("items").update({ household_id: w.eve.householdId }).eq("id", mine.id);
    expect(moveHouse.error).not.toBeNull();
  });

  it("can't insert as someone else or into another household", async () => {
    const asAlice = await w.bob.client.from("items").insert({ type: "event", title: "x", start_date: "2026-12-01", hat_id: hats.home, owner_id: w.alice.id });
    expect(asAlice.error?.code).toBe("42501");
    const eveHat = (await w.eve.client.from("hats").select("id").eq("name", "Home").single()).data!.id;
    const intoEve = await w.alice.client.from("items").insert({ type: "event", title: "x", start_date: "2026-12-01", hat_id: eveHat, household_id: w.eve.householdId });
    expect(intoEve.error?.code).toBe("42501");
  });

  it("hat must belong to the item's household", async () => {
    const eveHat = (await w.eve.client.from("hats").select("id").eq("name", "Home").single()).data!.id;
    const res = await w.alice.client.from("items").insert({ type: "event", title: "x", start_date: "2026-12-01", hat_id: eveHat, visibility: "private" });
    expect(res.error).not.toBeNull();
  });

  it("assignee must be a member of the household", async () => {
    ok(await w.alice.client.from("items").insert({ type: "event", title: "x", start_date: "2026-12-01", hat_id: hats.home, assigned_to: w.bob.id }));
    const res = await w.alice.client.from("items").insert({ type: "event", title: "x", start_date: "2026-12-01", hat_id: hats.home, assigned_to: w.eve.id });
    expect(res.error?.code).toBe("23503");
  });
});

describe("items: deleting an assignee", () => {
  it("clears the assignment but keeps the item in its household", async () => {
    const carol = await createUser("Carol");
    await joinHousehold(carol, w.alice.householdId);
    const row = await insertItem(w.alice, { hat_id: hats.home, assigned_to: carol.id });
    const { error } = await admin().auth.admin.deleteUser(carol.id);
    expect(error).toBeNull();
    const after = ok(await w.alice.client.from("items").select("assigned_to, household_id").eq("id", row.id).single());
    expect(after).toEqual({ assigned_to: null, household_id: w.alice.householdId });
  });
});

describe("items: shape constraints", () => {
  const bad: [string, Record<string, unknown>][] = [
    ["event without a date", { type: "event", start_date: null }],
    ["backlog with a date", { type: "backlog", start_date: "2026-12-01" }],
    ["recurring without rrule", { type: "recurring", start_date: "2026-12-01" }],
    ["event with rrule", { type: "event", start_date: "2026-12-01", rrule: "FREQ=WEEKLY" }],
    ["deadline with a time", { type: "deadline", start_date: "2026-12-01", start_time: "09:00" }],
    ["end before start", { type: "event", start_date: "2026-12-05", end_date: "2026-12-01" }],
    ["end time without start time", { type: "event", start_date: "2026-12-01", end_time: "10:00" }],
    ["until without rrule", { type: "deadline", start_date: "2026-12-01", rrule_until: "2027-12-01" }],
    ["blank title", { type: "event", start_date: "2026-12-01", title: "  " }],
  ];
  for (const [name, fields] of bad) {
    it(`rejects ${name}`, async () => {
      const res = await w.alice.client.from("items").insert({ title: "x", hat_id: hats.home, ...fields });
      expect(res.error?.code).toBe("23514");
    });
  }

  it("accepts valid shapes for every type", async () => {
    const good = [
      { type: "event", start_date: "2026-12-01", start_time: "14:00", end_time: "15:00" },
      { type: "event", start_date: "2026-12-20", end_date: "2026-12-22" },
      { type: "recurring", start_date: "2026-12-01", rrule: "FREQ=MONTHLY;BYMONTHDAY=1" },
      { type: "deadline", start_date: "2027-10-15", rrule: "FREQ=YEARLY", rrule_until: "2030-10-15" },
      { type: "goal" },
      { type: "backlog", priority: 1 },
    ];
    for (const g of good) ok(await w.alice.client.from("items").insert({ title: "ok", hat_id: hats.home, ...g }));
  });
});
