import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createUser, createWorld, ok, type World } from "./helpers";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});
afterAll(cleanup);

describe("signup bootstrap", () => {
  it("creates a household, profile, six hats with default visibility, and newsletter prefs", async () => {
    const u = await createUser("Newbie");
    const profile = ok(await u.client.from("profiles").select("*").eq("id", u.id).single());
    expect(profile).toMatchObject({ display_name: "Newbie", email: u.email });

    const household = ok(await u.client.from("households").select("*").single());
    expect(household).toMatchObject({ name: "Newbie's household", timezone: "America/Chicago" });

    const hats = ok(await u.client.from("hats").select("name, default_visibility").order("sort_order"));
    expect(hats).toEqual([
      { name: "Work", default_visibility: "private" },
      { name: "School", default_visibility: "private" },
      { name: "Home", default_visibility: "shared" },
      { name: "Pets", default_visibility: "shared" },
      { name: "Health", default_visibility: "private" },
      { name: "Personal", default_visibility: "private" },
    ]);

    const prefs = ok(await u.client.from("newsletter_prefs").select("*").single());
    expect(prefs).toMatchObject({ daily_email: false, weekly_email: true, ai_summary_daily: false });
  });
});

describe("households", () => {
  it("members see their household; outsiders don't", async () => {
    expect(ok(await w.bob.client.from("households").select("id"))).toEqual([{ id: w.alice.householdId }]);
    expect(ok(await w.eve.client.from("households").select("id").eq("id", w.alice.householdId))).toEqual([]);
  });

  it("members can rename; outsiders can't", async () => {
    ok(await w.bob.client.from("households").update({ name: "Our place" }).eq("id", w.alice.householdId));
    const evil = ok(await w.eve.client.from("households").update({ name: "Pwned" }).eq("id", w.alice.householdId).select());
    expect(evil).toEqual([]);
    const row = ok(await admin().from("households").select("name").eq("id", w.alice.householdId).single());
    expect(row.name).toBe("Our place");
  });

  it("users cannot create or delete households directly", async () => {
    const ins = await w.eve.client.from("households").insert({ name: "Mine" });
    expect(ins.error?.code).toBe("42501");
    const del = ok(await w.alice.client.from("households").delete().eq("id", w.alice.householdId).select());
    expect(del).toEqual([]);
  });
});

describe("profiles", () => {
  it("see self and household members, not outsiders", async () => {
    const ids = ok(await w.alice.client.from("profiles").select("id")).map((p: { id: string }) => p.id).sort();
    expect(ids).toEqual([w.alice.id, w.bob.id].sort());
    expect(ok(await w.eve.client.from("profiles").select("id").eq("id", w.alice.id))).toEqual([]);
  });

  it("can update own display_name only", async () => {
    ok(await w.alice.client.from("profiles").update({ display_name: "Ali" }).eq("id", w.alice.id));
    const other = ok(await w.alice.client.from("profiles").update({ display_name: "Bobby" }).eq("id", w.bob.id).select());
    expect(other).toEqual([]);
  });

  it("cannot move themselves into another household", async () => {
    const res = await w.eve.client.from("profiles").update({ household_id: w.alice.householdId }).eq("id", w.eve.id);
    expect(res.error?.code).toBe("42501");
    const row = ok(await admin().from("profiles").select("household_id").eq("id", w.eve.id).single());
    expect(row.household_id).toBe(w.eve.householdId);
  });
});

describe("household_invites", () => {
  it("members read their household's invites; outsiders and users can't write", async () => {
    ok(await admin().from("household_invites").insert({ household_id: w.alice.householdId, email: "x@test.local" }));
    expect(ok(await w.bob.client.from("household_invites").select("email"))).toEqual([{ email: "x@test.local" }]);
    expect(ok(await w.eve.client.from("household_invites").select("email"))).toEqual([]);
    const ins = await w.alice.client.from("household_invites").insert({ household_id: w.alice.householdId, email: "y@test.local" });
    expect(ins.error?.code).toBe("42501");
  });
});

describe("hats", () => {
  it("household members share hats; outsiders see none of them", async () => {
    const aliceHats = ok(await w.alice.client.from("hats").select("id"));
    const bobHats = ok(await w.bob.client.from("hats").select("id"));
    expect(bobHats).toHaveLength(6);
    expect(bobHats).toEqual(expect.arrayContaining(aliceHats));
    const eveSees = ok(await w.eve.client.from("hats").select("id").eq("household_id", w.alice.householdId));
    expect(eveSees).toEqual([]);
  });

  it("members can add/edit hats; outsiders can't add to another household", async () => {
    ok(await w.bob.client.from("hats").insert({ household_id: w.alice.householdId, name: "Wedding", default_visibility: "shared" }));
    const bad = await w.eve.client.from("hats").insert({ household_id: w.alice.householdId, name: "Spam" });
    expect(bad.error?.code).toBe("42501");
  });
});

describe("signed-out access", () => {
  it("anon can read nothing", async () => {
    for (const t of ["households", "profiles", "hats", "items", "completions", "newsletters"]) {
      const res = await anon().from(t).select("*").limit(1);
      expect(res.error?.code, t).toBe("42501");
    }
  });
});
