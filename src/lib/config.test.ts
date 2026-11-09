import { describe, expect, it } from "vitest";
import { HOUSEHOLD_TZ } from "./config";

describe("config", () => {
  it("defaults to America/Chicago", () => {
    expect(HOUSEHOLD_TZ).toBe("America/Chicago");
  });
  it("runs tests in a non-household system timezone", () => {
    expect(process.env.TZ).toBe("Asia/Tokyo");
  });
});
