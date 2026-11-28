import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanup, createWorld, hatId, insertItem, ok, type World } from "./helpers";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});
afterAll(cleanup);

const sub = (n: string) => ({ endpoint: `https://push.example.com/${n}`, p256dh: "p256dh-key", auth: "auth-key" });

describe("push_subscriptions (owner only)", () => {
  it("users add, read and remove only their own subscriptions", async () => {
    ok(await w.alice.client.from("push_subscriptions").insert(sub("alice")));
    ok(await w.bob.client.from("push_subscriptions").insert(sub("bob")));

    const mine = ok(await w.alice.client.from("push_subscriptions").select("user_id, endpoint"));
    expect(mine).toEqual([{ user_id: w.alice.id, endpoint: "https://push.example.com/alice" }]);
    expect(ok(await w.eve.client.from("push_subscriptions").select("id"))).toEqual([]);

    // Partner can't delete mine.
    expect(ok(await w.bob.client.from("push_subscriptions").delete().eq("endpoint", "https://push.example.com/alice").select())).toEqual([]);
    expect(ok(await admin().from("push_subscriptions").select("id").eq("user_id", w.alice.id))).toHaveLength(1);
  });

  it("can't insert a subscription for someone else", async () => {
    const res = await w.bob.client.from("push_subscriptions").insert({ ...sub("forged"), user_id: w.alice.id });
    expect(res.error?.code).toBe("42501");
  });

  it("clients can't update rows (last_daily_on is server-owned)", async () => {
    const res = await w.alice.client.from("push_subscriptions").update({ last_daily_on: "2026-01-01" }).eq("user_id", w.alice.id);
    expect(res.error?.code).toBe("42501");
  });

  it("only https endpoints", async () => {
    const res = await w.alice.client.from("push_subscriptions").insert({ ...sub("x"), endpoint: "http://insecure.example.com/x" });
    expect(res.error?.code).toBe("23514");
  });

  it("signed-out users get nothing", async () => {
    const res = await anon().from("push_subscriptions").select("id");
    expect(res.error?.code).toBe("42501");
  });

  it("owner can delete their own", async () => {
    ok(await w.alice.client.from("push_subscriptions").delete().eq("endpoint", "https://push.example.com/alice"));
    expect(ok(await w.alice.client.from("push_subscriptions").select("id"))).toEqual([]);
  });
});

describe("profiles.theme", () => {
  it("defaults to system; users update only their own; only allowed values", async () => {
    expect(ok(await w.alice.client.from("profiles").select("theme").eq("id", w.alice.id).single()).theme).toBe("system");
    ok(await w.alice.client.from("profiles").update({ theme: "dark" }).eq("id", w.alice.id));
    expect(ok(await admin().from("profiles").select("theme").eq("id", w.alice.id).single()).theme).toBe("dark");
    expect(ok(await w.alice.client.from("profiles").update({ theme: "light" }).eq("id", w.bob.id).select())).toEqual([]);
    const bad = await w.alice.client.from("profiles").update({ theme: "neon" }).eq("id", w.alice.id);
    expect(bad.error?.code).toBe("23514");
  });
});

describe("hats icon / show_color / info_only and items.info_only", () => {
  it("household members set a hat's icon and info-only; outsiders can't", async () => {
    const pets = await hatId(w.alice, "Pets");
    ok(await w.bob.client.from("hats").update({ icon: "🐶", show_color: false, info_only: true }).eq("id", pets));
    expect(ok(await w.alice.client.from("hats").select("icon, show_color, info_only").eq("id", pets).single())).toEqual({
      icon: "🐶",
      show_color: false,
      info_only: true,
    });
    expect(ok(await w.eve.client.from("hats").update({ icon: "💀" }).eq("id", pets).select())).toEqual([]);
  });

  it("items.info_only defaults to null (follow the hat) and can be overridden", async () => {
    const home = await hatId(w.alice, "Home");
    const item = await insertItem(w.alice, { type: "event", title: "Veterans Day", hat_id: home, start_date: "2026-11-11" });
    expect(ok(await w.alice.client.from("items").select("info_only").eq("id", item.id).single()).info_only).toBeNull();
    ok(await w.alice.client.from("items").update({ info_only: true }).eq("id", item.id));
    expect(ok(await w.alice.client.from("items").select("info_only").eq("id", item.id).single()).info_only).toBe(true);
  });
});

describe("profiles new-item defaults", () => {
  it("users set only their own; type must be valid; deleting the hat clears it", async () => {
    const tmpHat = ok(await w.alice.client.from("hats").insert({ household_id: w.alice.householdId, name: "Temp default" }).select("id").single());
    ok(await w.alice.client.from("profiles").update({ default_item_type: "recurring", default_hat_id: tmpHat.id }).eq("id", w.alice.id));
    expect(ok(await admin().from("profiles").select("default_item_type, default_hat_id").eq("id", w.alice.id).single())).toEqual({
      default_item_type: "recurring",
      default_hat_id: tmpHat.id,
    });
    expect(ok(await w.alice.client.from("profiles").update({ default_item_type: "goal" }).eq("id", w.bob.id).select())).toEqual([]);
    const bad = await w.alice.client.from("profiles").update({ default_item_type: "chore" }).eq("id", w.alice.id);
    expect(bad.error?.code).toBe("23514");

    ok(await w.alice.client.from("hats").delete().eq("id", tmpHat.id));
    expect(ok(await admin().from("profiles").select("default_hat_id").eq("id", w.alice.id).single()).default_hat_id).toBeNull();
  });
});
