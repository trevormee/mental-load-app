import { describe, expect, it } from "vitest";
import { isEmailAllowed, parseAllowlist } from "./allowlist";

describe("allowlist", () => {
  it("parses, trims and lowercases", () => {
    expect(parseAllowlist(" A@x.com, b@Y.com ,,")).toEqual(["a@x.com", "b@y.com"]);
  });
  it("unset or empty allows anyone", () => {
    expect(isEmailAllowed("anyone@x.com", undefined)).toBe(true);
    expect(isEmailAllowed("anyone@x.com", " ")).toBe(true);
  });
  it("when set, only listed emails (case-insensitive)", () => {
    expect(isEmailAllowed("A@X.com", "a@x.com,b@y.com")).toBe(true);
    expect(isEmailAllowed("c@z.com", "a@x.com,b@y.com")).toBe(false);
  });
});
