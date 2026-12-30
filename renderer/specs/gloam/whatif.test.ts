import { describe, expect, it } from "vitest";
import type { ScoredMod, WornItem } from "@/web/gloam/config";
import { gainOf, type Me } from "@/web/gloam/gains";
import { inShort, power, swapped, whatIf } from "@/web/gloam/whatif";

const mod = (
  key: string | null,
  value: number,
  els: ScoredMod["els"] = [],
  text = "",
): ScoredMod => ({ text, els, value, key, quality: 1, demand: 1 });
const cold = (n: number) => mod("coldRes", n, ["cold"]);
const chaos = (n: number) => mod("chaosRes", n, ["chaos"]);
const piece = (
  slot: string,
  mods: ScoredMod[],
  more: Partial<WornItem> = {},
): WornItem => ({ slot, name: slot, mods, ...more });
const dagger = (slot: string, phys: number, more = {}) =>
  piece(slot, [], {
    category: "Dagger",
    damage: { phys, ele: 0, aps: 1.5, crit: 10, bonus: 0, levels: 0, ...more },
  });

const me: Me = {
  res: { cold: 60, chaos: -15, lightning: 75, fire: 75 },
  stats: { Life: 2000, EnergyShield: 200, Dex: 100, ReqDex: 98 },
  worn: [
    dagger("Set I main hand", 100),
    dagger("Set I off hand", 80),
    dagger("Set II main hand", 60),
    piece("Left ring", [mod("flatPhys", 10), mod("dex", 10)]),
    piece("Gloves", [mod("attackSpeed", 10)]),
    piece("Boots", [cold(20)], { runes: { cold: 12 } }),
  ],
};

describe("one swap", () => {
  it("agrees with what an item sheet says", () => {
    const mods = [
      mod("flatPhys", 25),
      mod("critDamage", 20),
      cold(10),
      mod("life", 100),
    ];
    const one = gainOf(me, "Left ring", mods);
    const w = whatIf(me, { "Left ring": piece("", mods) }, true);
    expect(w.damage).toBeCloseTo(one.damage!, 6);
    expect(w.survival).toBeCloseTo(one.survival!, 6);
  });
  it("counts a weapon with its other hand", () => {
    const w = whatIf(me, { "Set I main hand": dagger("", 200) }, true);
    // flat damage from the ring is on both: (210 + 90) against (110 + 90)
    expect(w.damage).toBeCloseTo(0.5);
    expect(w.damage2).toBeCloseTo(0);
  });
});

describe("several at once", () => {
  it("wastes resistance past the cap once, not per piece", () => {
    const swaps = {
      "Left ring": piece("", [cold(30)]),
      "Gloves": piece("", [cold(30)]),
    };
    const w = whatIf(me, swaps, true);
    expect(w.res[0]).toEqual({ el: "cold", from: 60, to: 120, over: 45 });
    const alone = Object.entries(swaps).reduce(
      (a, [slot, p]) => a + gainOf(me, slot, p.mods).survival!,
      0,
    );
    expect(w.survival!).toBeLessThan(alone);
  });
  it("multiplies damage", () => {
    const a = whatIf(me, { "Set I main hand": dagger("", 200) }, true).damage!;
    const b = whatIf(
      me,
      { Gloves: piece("", [mod("attackSpeed", 21)]) },
      true,
    ).damage!;
    const both = whatIf(
      me,
      {
        "Set I main hand": dagger("", 200),
        "Gloves": piece("", [mod("attackSpeed", 21)]),
      },
      true,
    ).damage!;
    expect(both).toBeCloseTo((1 + a) * (1 + b) - 1, 6);
  });
  it("loses the runes unless they move along", () => {
    const swap = { Boots: piece("", [cold(20)]) };
    expect(whatIf(me, swap, true).res[0].to).toBe(60);
    expect(whatIf(me, swap, false).res[0].to).toBe(48);
  });
  it("warns when a requirement or a resistance breaks", () => {
    const w = whatIf(
      me,
      { "Left ring": piece("", [chaos(10)]), "Boots": null },
      false,
    );
    expect(w.warnings).toEqual([
      "Dexterity drops to 90, and something you use needs 98.",
      "Cold resistance falls from 60% to 28%.",
    ]);
  });
});

it("doesn't touch your real gear", () => {
  const before = JSON.stringify(me);
  swapped(me.worn, { Boots: null });
  whatIf(me, { Boots: null }, false);
  expect(JSON.stringify(me)).toBe(before);
});
it("has no damage without a weapon", () => {
  expect(power({ ...me, worn: [] }, [])).toBeNull();
});
it("says so when the weapon sets pull apart", () => {
  const w = whatIf(me, { "Set II main hand": dagger("", 200) }, true);
  expect(inShort(w)).toBe("Weapon set II hits harder, set I stays as it is.");
});
it("says it in short", () => {
  const w = whatIf(me, { "Set I main hand": dagger("", 200) }, true);
  expect(inShort(w)).toBe("Hits harder.");
  expect(inShort({ ...w, survival: -0.1 })).toBe("Hits harder, dies sooner.");
  expect(inShort({ ...w, damage: null, survival: null })).toMatch(/Not enough/);
});
