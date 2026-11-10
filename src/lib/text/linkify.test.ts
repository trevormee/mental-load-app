import { describe, expect, it } from "vitest";
import { linkify } from "./linkify";

describe("linkify", () => {
  it("plain text is one segment", () => {
    expect(linkify("Heartgard, chewable")).toEqual([{ kind: "text", text: "Heartgard, chewable" }]);
  });

  it("finds URLs and trims trailing punctuation", () => {
    expect(linkify("Portal: https://example.com/pay?x=1.")).toEqual([
      { kind: "text", text: "Portal: " },
      { kind: "url", text: "https://example.com/pay?x=1", href: "https://example.com/pay?x=1" },
      { kind: "text", text: "." },
    ]);
  });

  it("adds https:// to www links and keeps balanced parens", () => {
    const segs = linkify("see www.vet.com and (https://en.wikipedia.org/wiki/Foo_(bar))");
    expect(segs[1]).toEqual({ kind: "url", text: "www.vet.com", href: "https://www.vet.com" });
    expect(segs[3]).toEqual({ kind: "url", text: "https://en.wikipedia.org/wiki/Foo_(bar)", href: "https://en.wikipedia.org/wiki/Foo_(bar)" });
  });

  it("finds US phone numbers in common formats", () => {
    for (const p of ["(312) 555-0142", "312-555-0142", "312.555.0142", "3125550142", "+1 312 555 0142"]) {
      const segs = linkify(`Agent: ${p} ask for Sam`);
      expect(segs[1], p).toEqual({ kind: "phone", text: p, href: "tel:+13125550142" });
    }
  });

  it("doesn't turn longer digit runs (account/card numbers) into phone links", () => {
    expect(linkify("Policy 123456789012").every((s) => s.kind === "text")).toBe(true);
    expect(linkify("Card 4111111111111111").every((s) => s.kind === "text")).toBe(true);
  });

  it("handles multiple matches and newlines", () => {
    const segs = linkify("Call 312-555-0142\nor visit https://a.com");
    expect(segs.map((s) => s.kind)).toEqual(["text", "phone", "text", "url"]);
  });
});
