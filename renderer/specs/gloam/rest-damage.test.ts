import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { scoreMods, weightOf, wornFrom } from "@/web/gloam/build";
import { compareWeapons, damageOf, restFactor } from "@/web/gloam/damage";
import { gainOf, type Me } from "@/web/gloam/gains";
import { spellPower } from "@/web/gloam/spell-damage";
import { whatIf } from "@/web/gloam/whatif";

const read = (kind: string, base: string, ...mods: string[]) =>
  parseClipboard(
    `Item Class: ${kind}\nRarity: Rare\nDoom Bite\n${base}\n--------\nItem Level: 80\n--------\n${mods
      .map((m) => `{ Prefix Modifier "X" (Tier: 3) }\n${m}`)
      .join("\n")}`,
  )._unsafeUnwrap();
const dagger = (...mods: string[]) => read("Daggers", "Glass Shank", ...mods);
const FLAT = "Adds 20 to 40 Lightning Damage";
const crit = { scale: 1, boost: 1, known: false };

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("mods that add to a hit from outside the weapon's numbers", () => {
  const more = (mod: string, two = false) => {
    const plain = wornFrom(dagger(FLAT), "Set I main hand");
    const worn = two ? [plain, { ...plain, slot: "Set I off hand" }] : [plain];
    return compareWeapons(
      damageOf(dagger(FLAT, mod))!,
      "Dagger",
      worn,
      crit,
    )[0];
  };
  const d = () => damageOf(dagger(FLAT))!;

  it("count on a weapon, by how much of the hit they work on", () => {
    const share = 30 / (30 + d().phys);
    // at level 84 on top of some 340% from tree and gems
    const inc = more("60% increased Elemental Damage with Attacks");
    expect(inc.more).toBeCloseTo((share * 60) / 440, 3);
    expect(inc.parts.rest).toBeCloseTo(inc.more, 3);
    const pen = "Hits with this Weapon Penetrate 20% Lightning Resistance";
    expect(more(pen).more).toBeCloseTo((share * 20) / 70, 3);
    expect(more(pen.replace("Lightning", "Cold")).more).toBeCloseTo(0, 5);
    // only this weapon's hits: half of them
    expect(more(pen, true).more).toBeCloseTo((share * 20) / 70 / 2, 3);
  });
  it("count on gloves, rings and amulets, and in Try swaps", () => {
    const me: Me = {
      res: {},
      worn: [wornFrom(dagger(FLAT), "Set I main hand")],
    };
    const gives = (kind: string, base: string, mod: string) => {
      const item = read(kind, base, mod);
      const slot = "Left ring";
      const gain = gainOf(me, slot, scoreMods(item)).damage!;
      const swap = whatIf(me, { [slot]: wornFrom(item, slot) }, false).damage!;
      expect(swap).toBeCloseTo(gain, 5);
      return gain;
    };
    const ring = (mod: string) => gives("Rings", "Pearl Ring", mod);
    expect(ring("5% increased Skill Speed")).toBeCloseTo(0.05, 3);
    expect(ring("30% increased Lightning Damage")).toBeGreaterThan(0.01);
    expect(ring("30% increased Chaos Damage")).toBe(0);
    expect(
      gives(
        "Gloves",
        "Stocky Mitts",
        "Damage Penetrates 12% Lightning Resistance",
      ),
    ).toBeGreaterThan(0.03);
  });
  it("takes flat damage for what it is added to", () => {
    const me: Me = {
      res: {},
      worn: [wornFrom(dagger(FLAT), "Set I main hand")],
    };
    const ring = (mod: string) =>
      gainOf(me, "Left ring", scoreMods(read("Rings", "Pearl Ring", mod)))
        .damage!;
    const plain = ring("Adds 5 to 15 Lightning damage to Attacks");
    expect(plain).toBeGreaterThan(0.1);
    expect(ring("Adds 5 to 15 Chaos Damage to Attacks")).toBeCloseTo(plain, 5);
    expect(ring("Adds 1 to 94 Lightning Damage to Unarmed Melee Hits")).toBe(0);
    expect(ring("Adds 5 to 15 Lightning Damage against Shocked Enemies")).toBe(
      0,
    );
  });
  it("leaves a plain weapon alone", () => {
    expect(restFactor([d()])).toBe(1);
  });
  it("counts skill speed for spells too", () => {
    const [m] = scoreMods(
      read("Amulets", "Crimson Amulet", "6% increased Skill Speed"),
    );
    expect(weightOf(m, { attackSpeed: 1, castSpeed: 4 })).toBe(4);
    const s = {
      way: "spell",
      spells: true,
      sure: true,
      main: null,
      kinds: new Set(["Spell"]),
      hits: ["Fire"],
      held: [],
      weapons: [],
      facts: [],
    } as never;
    expect(spellPower([{ mods: [m] }], s, undefined)).toBeGreaterThan(
      spellPower([], s, undefined),
    );
  });
  it("count for all your hits, if you hit that way", () => {
    const me: Me = {
      res: {},
      level: 74,
      worn: [wornFrom(dagger(FLAT), "Set I main hand")],
    };
    const ring = (mod: string, level = 74) =>
      gainOf(
        { ...me, level },
        "Left ring",
        scoreMods(read("Rings", "Pearl Ring", mod)),
      ).damage!;
    // the engine has 6.6% for it on a real level 74 build
    expect(ring("12% increased Attack Damage")).toBeCloseTo(0.067, 2);
    expect(ring("12% increased Attack Damage", 92)).toBeCloseTo(0.018, 2);
    expect(ring("12% increased Melee Damage")).toBeGreaterThan(0.05);
    expect(ring("12% increased Damage with Daggers")).toBeGreaterThan(0.05);
    expect(ring("12% increased Damage with Bows")).toBeCloseTo(0, 5);
    const physical = ring("12% increased Global Physical Damage");
    expect(physical).toBeGreaterThan(0.005);
    expect(physical).toBeLessThan(0.05);
  });
});
