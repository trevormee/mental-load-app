import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath } from "./paths";

describe("isPublicPath", () => {
  it("only login and the auth callback are public", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/calendar")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
    expect(isPublicPath("/auth/other")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps in-app paths, including query strings", () => {
    expect(safeNextPath("/items")).toBe("/items");
    expect(safeNextPath("/calendar?view=week&date=2026-11-09")).toBe("/calendar?view=week&date=2026-11-09");
  });
  it("falls back to /calendar for empty or unsafe targets", () => {
    for (const bad of [null, undefined, "", "items", "https://evil.com", "//evil.com", "/\\evil.com", "/x\n", "javascript:alert(1)"]) {
      expect(safeNextPath(bad), String(bad)).toBe("/calendar");
    }
  });
  it("doesn't bounce back to login or the callback", () => {
    expect(safeNextPath("/login")).toBe("/calendar");
    expect(safeNextPath("/auth/callback?code=x")).toBe("/calendar");
  });
});
