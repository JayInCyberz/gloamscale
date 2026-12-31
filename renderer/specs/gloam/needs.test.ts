import { describe, expect, it } from "vitest";
import { sayNeed } from "@/web/gloam/use-needs";

const storm = {
  buy: "Greater Storm Rune",
  count: 3,
  title: "Put 3 Greater Storm Runes in your armour",
  gains: [{ el: "lightning" as const, from: 2, to: 56 }],
};

describe("what you need yourself", () => {
  it("says how many to keep and what for", () => {
    expect(sayNeed([storm], "Greater Storm Rune", 5)).toBe(
      "Keep 3 of them for yourself: put 3 Greater Storm Runes in your armour. It takes lightning from 2% to 56%.",
    );
    expect(sayNeed([storm], "Greater Storm Rune", 1)).toMatch(
      /^Keep it for yourself: .* You need 2 more\.$/,
    );
    expect(sayNeed([storm], "Greater Desert Rune", 1)).toBe("");
  });
});
