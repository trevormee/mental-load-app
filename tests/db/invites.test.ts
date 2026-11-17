import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createUser, createWorld, ok, type World } from "./helpers";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});
afterAll(cleanup);

const email = (tag: string) => `${tag}-${randomUUID()}@test.local`;

describe("household_invites RLS", () => {
  it("members can invite into their own household, as themselves", async () => {
    ok(await w.bob.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.bob.id, email: email("ok") }));
  });

  it("can't invite as someone else, or into another household", async () => {
    const asAlice = await w.bob.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: email("x") });
    expect(asAlice.error?.code).toBe("42501");
    const intoAlice = await w.eve.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.eve.id, email: email("x") });
    expect(intoAlice.error?.code).toBe("42501");
  });

  it("one pending invite per email (case-insensitive)", async () => {
    const e = email("dup");
    ok(await w.alice.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e }));
    const dup = await w.eve.client.from("household_invites").insert({ household_id: w.eve.householdId, invited_by: w.eve.id, email: e.toUpperCase() });
    expect(dup.error?.code).toBe("23505");
  });

  it("members can cancel their household's invites; outsiders can't", async () => {
    const e = email("cancel");
    const row = ok(await w.alice.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e }).select("id").single());
    expect(ok(await w.eve.client.from("household_invites").delete().eq("id", row.id).select())).toEqual([]);
    expect(ok(await w.bob.client.from("household_invites").delete().eq("id", row.id).select())).toHaveLength(1);
  });

  it("the invite token is not something users can set or update", async () => {
    const e = email("tok");
    const row = ok(await w.alice.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e }).select("id, token").single());
    expect(row.token).toMatch(/^[0-9a-f]{48}$/);
    expect(ok(await w.alice.client.from("household_invites").update({ accepted_at: new Date().toISOString() }).eq("id", row.id).select())).toEqual([]);
  });
});

describe("signup trigger with a pending invite", () => {
  it("joins the inviter's household: no new household or hats, invite marked accepted", async () => {
    const e = email("fiancee");
    ok(await w.alice.client.from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e }));
    const householdsBefore = ok(await admin().from("households").select("id", { count: "exact", head: false })).length;

    const her = await createUser("Fiancee", e);
    expect(her.householdId).toBe(w.alice.householdId);
    expect(ok(await admin().from("households").select("id")).length).toBe(householdsBefore);
    expect(ok(await admin().from("hats").select("id").eq("household_id", w.alice.householdId))).toHaveLength(6);
    const invite = ok(await admin().from("household_invites").select("accepted_at").ilike("email", e).single());
    expect(invite.accepted_at).not.toBeNull();
    expect(ok(await her.client.from("newsletter_prefs").select("user_id"))).toEqual([{ user_id: her.id }]);

    // She sees Alice's shared hats/household, Alice sees her as a member.
    expect(ok(await her.client.from("households").select("id"))).toEqual([{ id: w.alice.householdId }]);
    const names = ok(await w.alice.client.from("profiles").select("display_name")).map((p: { display_name: string }) => p.display_name);
    expect(names).toContain("Fiancee");
  });

  it("an expired invite is ignored (own household instead)", async () => {
    const e = email("late");
    ok(await admin().from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e, expires_at: new Date(Date.now() - 1000).toISOString() }));
    const late = await createUser("Late", e);
    expect(late.householdId).not.toBe(w.alice.householdId);
  });

  it("an accepted invite isn't reused", async () => {
    const e = email("again");
    ok(await admin().from("household_invites").insert({ household_id: w.alice.householdId, invited_by: w.alice.id, email: e, accepted_at: new Date().toISOString() }));
    const u = await createUser("Again", e);
    expect(u.householdId).not.toBe(w.alice.householdId);
  });
});
