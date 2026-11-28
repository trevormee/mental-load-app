import { describe, expect, it } from "vitest";
import { effectiveInfoOnly } from "./infoOnly";

describe("effectiveInfoOnly", () => {
  it("follows the hat unless the item overrides it", () => {
    expect(effectiveInfoOnly(null, true)).toBe(true);
    expect(effectiveInfoOnly(null, false)).toBe(false);
    expect(effectiveInfoOnly(false, true)).toBe(false);
    expect(effectiveInfoOnly(true, false)).toBe(true);
    expect(effectiveInfoOnly(undefined, undefined)).toBe(false);
  });
});
