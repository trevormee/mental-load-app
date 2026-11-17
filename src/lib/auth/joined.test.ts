import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("not used"); } }));

const { isPendingInvite } = await import("./joined");

describe("isPendingInvite", () => {
  it("invited and never joined → pending", () => {
    expect(isPendingInvite({ invited_at: "2026-11-17T00:00:00Z", app_metadata: {} })).toBe(true);
  });
  it("joined → not pending (even though Supabase may set last_sign_in_at early)", () => {
    expect(isPendingInvite({ invited_at: "2026-11-17T00:00:00Z", app_metadata: { joined_at: "2026-11-17T01:00:00Z" } })).toBe(false);
  });
  it("never invited (household creator) → not pending", () => {
    expect(isPendingInvite({ invited_at: undefined, app_metadata: {} })).toBe(false);
  });
});
