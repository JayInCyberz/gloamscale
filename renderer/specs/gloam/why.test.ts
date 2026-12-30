import { describe, expect, it } from "vitest";
import type { FitResult } from "@/web/gloam/build";
import { orbDoes } from "@/web/gloam/craft";
import { takeLess } from "@/web/gloam/suggest";
import { whyCall, whyPrice } from "@/web/gloam/why";
import { waysOut } from "@/web/gloam/sheet";

const fmt = (ex: number) => `${Math.round(ex * 10) / 10} ex`;
const deal = {
  list: 9.2,
  quick: 7,
  low: 5,
  mid: 10,
  count: 8,
  trust: "good" as const,
  listed: true,
  notes: [],
};
const state = { basis: ["Life 90", "Cold res 40"], total24: 40, rows: [] };
const fit = {
  usable: true,
  slot: "Belt",
  score: 5,
  wornScore: 9,
  damage: null,
} as unknown as FitResult;

describe("the reasons", () => {
  it("say where the price comes from", () => {
    const text = whyPrice(deal, state, fmt).join(" ");
    expect(text).toContain("Life 90, Cold res 40");
    expect(text).toContain("8 sellers");
    expect(text).toContain("a little under");
    const held = whyPrice({ ...deal, list: 6 }, state, fmt).join(" ");
    expect(held).toContain("at least as good is up for about 6 ex");
  });
  it("say why to list, and why not to keep", () => {
    const ways = waysOut(
      { ex: 9.2, tag: "9 ex" },
      [{ action: "Disenchant", gets: "1 Regal Shard", worth: 0.1 }],
      2,
    );
    const text = whyCall("List it", fit, deal, ways, 2, fmt);
    expect(text).toContain("over your minimum of 2 ex");
    expect(text).toContain("0.1 ex from disenchanting");
    expect(text).toContain("5 for your build against 9");
  });
  it("puts resistance as what hits you less", () => {
    // 98 of 100 gets through now, 84 after
    expect(takeLess("cold", 2, 16)).toContain("14% less");
    // the same points save more near the cap
    expect(takeLess("cold", 61, 75)).toContain("36% less");
    expect(takeLess("cold", 75, 89)).toBe("");
  });
  it("knows every orb the plans use", () => {
    for (const o of ["Transmutation", "Augmentation", "Alchemy"])
      expect(orbDoes(`Orb of ${o}`)).not.toBe("");
    for (const o of ["Regal Orb", "Greater Exalted Orb", "Perfect Chaos Orb"])
      expect(orbDoes(o)).not.toBe("");
    expect(orbDoes("Greater Exalted Orb")).toContain("lowest tiers");
  });
});
