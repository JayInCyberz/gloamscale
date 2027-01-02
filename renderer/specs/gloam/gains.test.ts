import { describe, expect, it } from "vitest";
import { Element, ScoredMod, WornItem } from "@/web/gloam/config";
import { RES_KEY } from "@/web/gloam/build";
import {
  Bid,
  gainOf,
  Me,
  perCoin,
  rankBids,
  rankCrafts,
  sayGain,
  sayRate,
  sum,
  survivalOf,
  toKill,
} from "@/web/gloam/gains";

const mod = (key: string, value: number, text = ""): ScoredMod => ({
  text,
  key,
  els: [],
  value,
  quality: 0.5,
  demand: 1,
});
const res = (el: Element, value: number): ScoredMod => ({
  ...mod(RES_KEY[el], value),
  els: [el],
});
const worn = (slot: string, mods: ScoredMod[], more = {}): WornItem =>
  ({ slot, name: slot, rarity: "Rare", mods, ...more }) as WornItem;
const dagger = (slot: string) =>
  worn(slot, [], {
    category: "Dagger",
    damage: {
      phys: 80,
      ele: 20,
      chaos: 0,
      aps: 1.5,
      crit: 10,
      bonus: 0,
      levels: 0,
    },
  });
const me = (more: Partial<Me> = {}): Me => ({
  res: { cold: 2, chaos: -15, lightning: 75, fire: 75 },
  worn: [dagger("Set I main hand"), dagger("Set I off hand")],
  stats: { Life: 1500, EnergyShield: 300 },
  ...more,
});

describe("survival", () => {
  it("is raw damage over what gets through", () => {
    // nothing resisted: 1000 life takes 1000 of each
    expect(toKill(1000, 0, { cold: 0, chaos: 0, lightning: 0, fire: 0 })).toBe(
      1000,
    );
    // everything halved but physical: 5 / (1 + 4 × 0.5)
    expect(
      toKill(1000, 0, { cold: 50, chaos: 50, lightning: 50, fire: 50 }),
    ).toBeCloseTo((1000 * 5) / 3);
    // chaos runs through the shield twice as fast
    expect(
      toKill(500, 500, { cold: 0, chaos: 0, lightning: 0, fire: 0 }),
    ).toBeCloseTo(5 / (4 / 1000 + 1 / 750));
    // one life is Chaos Inoculation: chaos does nothing
    expect(
      toKill(1, 999, { cold: 0, chaos: 0, lightning: 0, fire: 0 }),
    ).toBeCloseTo(1250);
  });
  it("counts nothing past the cap", () => {
    expect(survivalOf(me(), { res: { fire: 30 } })).toBeCloseTo(0);
    expect(survivalOf(me(), { res: { cold: 73 } })).toBeCloseTo(
      survivalOf(me(), { res: { cold: 99 } })!,
    );
  });
  it("grows with cold, chaos and life", () => {
    expect(survivalOf(me(), { res: { cold: 30 } })).toBeGreaterThan(0.05);
    expect(survivalOf(me(), { res: {}, life: 180 })).toBeCloseTo(0.1, 1);
  });
  it("needs all four resistances, and can do without life", () => {
    const some = me({
      res: { cold: 2, chaos: null, lightning: 75, fire: 75 },
    });
    expect(survivalOf(some, { res: { cold: 30 } })).toBeNull();
    expect(
      survivalOf(me({ stats: undefined }), { res: { cold: 30 } }),
    ).toBeGreaterThan(0.05);
  });
});

describe("a piece against the one it replaces", () => {
  it("takes off what the old one gave", () => {
    const ring = worn("Left ring", [res("cold", 30), mod("life", 50)]);
    const who = me({ worn: [...me().worn, ring] });
    const same = gainOf(who, "Left ring", ring.mods);
    expect(same.damage).toBeCloseTo(0);
    expect(same.survival).toBeCloseTo(0);
    expect(gainOf(who, "Left ring", []).survival).toBeLessThan(-0.05);
  });
  it("adds flat damage to the hits of the weapon", () => {
    // 100 a hit, 10 more
    const g = gainOf(me(), "Left ring", [mod("flatPhys", 10)]);
    expect(g.damage).toBeCloseTo(0.1);
    expect(gainOf(me(), "Gloves", [mod("attackSpeed", 10)]).damage).toBeCloseTo(
      0.1,
    );
    expect(gainOf(me(), "Gloves", [mod("meleeLevel", 1)]).damage).toBeCloseTo(
      0.05,
    );
  });
  it("adds crit to what you have already", () => {
    const g = gainOf(me(), "Amulet", [mod("critDamage", 50)]);
    // 10% crits at +100% become +150%: 1.10 to 1.15
    expect(g.damage).toBeCloseTo(1.15 / 1.1 - 1);
  });
  it("knows no damage without a weapon, and takes a weapon's from outside", () => {
    expect(
      gainOf(me({ worn: [] }), "Amulet", [mod("critDamage", 50)]).damage,
    ).toBeNull();
    expect(gainOf(me(), "Set I main hand", [], 0.2).damage).toBe(0.2);
  });
});

describe("crits of spells", () => {
  it("add nothing to weapon hits", () => {
    const spell = "35% increased Critical Spell Damage Bonus";
    expect(sum([mod("critDamage", 35, spell)], "critDamage")).toBe(0);
    expect(sum([mod("critDamage", 35, "35% crit")], "critDamage")).toBe(35);
  });
});

describe("for the money", () => {
  const bid = (
    id: string,
    slot: string,
    ex: number,
    damage: number,
    survival: number,
  ): Bid => ({
    id,
    slot,
    ex,
    name: id,
    price: "",
    about: "",
    gain: { damage, survival },
  });
  it("ranks by gain per exalted, one a slot, one item once", () => {
    const list = rankBids([
      bid("dear", "Boots", 20, 0, 0.2),
      bid("cheap", "Boots", 5, 0, 0.1),
      bid("ring", "Left ring", 2, 0.02, 0.06),
      bid("ring", "Right ring", 2, 0.02, 0.05),
      bid("other", "Right ring", 4, 0.02, 0.05),
      bid("none", "Belt", 1, 0, 0),
      bid("soft", "Amulet", 1, 0.3, -0.1),
    ]);
    expect(list.map((b) => b.id)).toEqual(["ring", "cheap", "other"]);
  });
  it("speaks in divines when it costs one", () => {
    expect(perCoin(0.3, 600, 300)).toEqual({ each: 0.15, coin: "divine" });
    const g = { damage: 0.04, survival: 0.072 };
    expect(sayGain(g)).toBe("+4% damage, +7.2% survival");
    expect(sayRate(g, 5, 300)).toBe("2.2% per exalted");
    expect(sayRate({ damage: 0.0001, survival: 0 }, 1, 300)).toContain(
      "under 0.1%",
    );
    expect(sayGain({ damage: null, survival: -0.031 })).toBe("−3.1% survival");
  });
});

describe("which piece is most worth crafting", () => {
  it("puts the most for your money first and leaves out what hardly helps", () => {
    const row = (
      slot: string,
      ex: number,
      damage: number,
      survival: number,
    ) => ({
      slot,
      ex,
      gain: { damage, survival },
    });
    const list = rankCrafts([
      row("Belt", 20, 0, 0.1),
      row("Left ring", 8, 1, 0.02),
      row("Amulet", 5, -0.2, 0.9),
      row("Boots", 2, 0, 0.01),
    ]);
    expect(list.map((r) => r.slot)).toEqual(["Left ring", "Belt"]);
  });
});
