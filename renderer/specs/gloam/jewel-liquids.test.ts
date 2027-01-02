import { describe, expect, it } from "vitest";
import {
  isLiquid,
  modsOfJewel,
  modsOfWorn,
  swapFor,
} from "@/web/gloam/jewel-liquids";

const jewel = `Item Class: Jewels
Rarity: Rare
Dread Spark
Emerald
--------
Item Level: 80
--------
{ Prefix Modifier "Piercing" (Tier: 1) — Damage }
12(8-14)% increased Elemental Damage
{ Fractured Suffix Modifier "of Annihilating" (Tier: 1) — Critical }
15(12-18)% increased Critical Damage Bonus (fractured)
{ Suffix Modifier "of Alacrity" (Tier: 1) — Speed }
3(2-4)% increased Attack Speed`;

describe("Liquid Emotions on a jewel", () => {
  it("knows which emotions work on jewels", () => {
    expect(isLiquid("Concentrated Liquid Fear")).toBe(true);
    expect(isLiquid("Ancient Liquid Fear")).toBe(false);
    expect(isLiquid("Chaos Orb")).toBe(false);
  });
  it("reads the sides and the lines of a copied jewel", () => {
    expect(modsOfJewel({ rawText: jewel })).toEqual([
      { side: "p", lines: ["12% increased Elemental Damage"] },
      {
        side: "s",
        lines: ["15% increased Critical Damage Bonus"],
        locked: true,
      },
      { side: "s", lines: ["3% increased Attack Speed"] },
    ]);
  });
  it("finds the sides of one you wear in the lists", () => {
    const of = (lines: string[]) =>
      modsOfWorn({ node: 1, name: "", base: "Emerald", rarity: "RARE", lines });
    expect(
      of([
        "9% increased Accuracy Rating",
        "15% increased Critical Damage Bonus",
        "3% increased Attack Speed",
      ])?.map((m) => m.side),
    ).toEqual(["p", "s", "s"]);
    expect(of(["Something else", "a", "b"])).toBeNull();
  });
  it("counts what goes against what comes", () => {
    const mods = [
      { side: "p" as const, gives: 0.04 },
      { side: "p" as const, gives: 0 },
      { side: "s" as const, gives: 0.02 },
    ];
    const swap = swapFor(mods, [{ side: "s", gives: 0.05 }])!;
    expect(swap.mean).toBeCloseTo(0.03, 5);
    expect(swap.better).toBe(1);
    expect(swap.full).toBe(false);
  });
  it("only counts its own side when that is full, and never a fractured mod", () => {
    const mods = [
      { side: "p" as const, gives: 0.1 },
      { side: "s" as const, gives: 0.02, locked: true },
      { side: "s" as const, gives: 0.03 },
    ];
    const swap = swapFor(mods, [{ side: "s", gives: 0.05 }])!;
    expect(swap.full).toBe(true);
    expect(swap.mean).toBeCloseTo(0.02, 5);
    // with a place more on that side any of them can go
    const room = swapFor(mods, [{ side: "s", gives: 0.05 }], { s: 1 })!;
    expect(room.full).toBe(false);
    expect(room.mean).toBeCloseTo((-0.05 + 0.02) / 2, 5);
  });
  it("lets Potent Liquid Ferocity lift the other side", () => {
    const mods = [
      { side: "p" as const, gives: 0 },
      { side: "s" as const, gives: 0.1 },
    ];
    // as a prefix: the empty prefix goes, +50% of 0.1; or the suffix goes, -0.1
    const swap = swapFor(mods, [{ side: "p", gives: 0, lifts: 0.5 }])!;
    expect(swap.mean).toBeCloseTo((0.05 - 0.1) / 2, 5);
    expect(swap.better).toBe(0.5);
  });
});
