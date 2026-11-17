import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, isPublicPath, safeNextPath } from "./paths";

describe("isPublicPath", () => {
  it("only sign-in, auth and install routes are public", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/callback")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
    expect(isPublicPath("/install")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/icon/192")).toBe(true);
    expect(isPublicPath("/apple-icon")).toBe(true);
    expect(isPublicPath("/iconography")).toBe(false);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath(DEFAULT_AFTER_LOGIN)).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
    expect(isPublicPath("/auth/other")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps in-app paths, including query strings", () => {
    expect(safeNextPath("/items")).toBe("/items");
    expect(safeNextPath("/calendar?view=week&date=2026-11-09")).toBe("/calendar?view=week&date=2026-11-09");
  });
  it("falls back to home for empty or unsafe targets", () => {
    for (const bad of [null, undefined, "", "items", "https://evil.com", "//evil.com", "/\\evil.com", "/x\n", "javascript:alert(1)"]) {
      expect(safeNextPath(bad), String(bad)).toBe(DEFAULT_AFTER_LOGIN);
    }
  });
  it("doesn't bounce back to login or the callback", () => {
    expect(safeNextPath("/login")).toBe(DEFAULT_AFTER_LOGIN);
    expect(safeNextPath("/auth/callback?code=x")).toBe(DEFAULT_AFTER_LOGIN);
  });
});

describe("home", () => {
  it("is the Review page", () => {
    expect(DEFAULT_AFTER_LOGIN).toBe("/review");
  });
});
