import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, cleanup, createWorld, ok, type World } from "./helpers";

let w: World;
beforeAll(async () => {
  w = await createWorld();
});
afterAll(cleanup);

describe("newsletters (owner only; written by the server)", () => {
  let id: string;
  beforeAll(async () => {
    id = ok(
      await admin()
        .from("newsletters")
        .insert({ user_id: w.alice.id, kind: "daily", period_start: "2026-11-09", period_end: "2026-11-09", data: {} })
        .select("id")
        .single(),
    ).id;
  });

  it("owner reads and marks read; partner and outsider see nothing", async () => {
    expect(ok(await w.alice.client.from("newsletters").select("id"))).toEqual([{ id }]);
    ok(await w.alice.client.from("newsletters").update({ read_at: new Date().toISOString() }).eq("id", id));
    expect(ok(await w.bob.client.from("newsletters").select("id"))).toEqual([]);
    expect(ok(await w.eve.client.from("newsletters").select("id"))).toEqual([]);
    expect(ok(await w.bob.client.from("newsletters").update({ read_at: null }).eq("id", id).select())).toEqual([]);
  });

  it("users can't create or delete editions", async () => {
    const ins = await w.alice.client.from("newsletters").insert({ user_id: w.alice.id, kind: "weekly", period_start: "2026-11-08", period_end: "2026-11-14", data: {} });
    expect(ins.error?.code).toBe("42501");
    expect(ok(await w.alice.client.from("newsletters").delete().eq("id", id).select())).toEqual([]);
  });

  it("one edition per user/kind/period", async () => {
    const dup = await admin().from("newsletters").insert({ user_id: w.alice.id, kind: "daily", period_start: "2026-11-09", period_end: "2026-11-09", data: {} });
    expect(dup.error?.code).toBe("23505");
  });
});

describe("newsletter_prefs (owner only)", () => {
  it("each user sees and edits only their own prefs", async () => {
    const mine = ok(await w.alice.client.from("newsletter_prefs").select("user_id"));
    expect(mine).toEqual([{ user_id: w.alice.id }]);
    ok(await w.alice.client.from("newsletter_prefs").update({ daily_email: true }).eq("user_id", w.alice.id));
    expect(ok(await w.bob.client.from("newsletter_prefs").update({ daily_email: true }).eq("user_id", w.alice.id).select())).toEqual([]);
    const ins = await w.eve.client.from("newsletter_prefs").insert({ user_id: w.alice.id });
    expect(ins.error?.code).toBe("42501");
  });
});

describe("ai_usage (owner reads; server writes)", () => {
  it("owner reads own rows; others see nothing; users can't insert", async () => {
    ok(await admin().from("ai_usage").insert({ user_id: w.alice.id, feature: "capture", model: "claude-haiku-5-5", input_tokens: 10, output_tokens: 5, cost_usd: 0.000004 }));
    expect(ok(await w.alice.client.from("ai_usage").select("feature"))).toEqual([{ feature: "capture" }]);
    expect(ok(await w.bob.client.from("ai_usage").select("id"))).toEqual([]);
    const ins = await w.alice.client.from("ai_usage").insert({ user_id: w.alice.id, feature: "x", model: "x" });
    expect(ins.error?.code).toBe("42501");
  });
});
