import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  compareWeapons,
  critFrom,
  damageOf,
  perSecond,
  perSecondOfTwo,
  runesFor,
  stepsOf,
} from "@/web/gloam/damage";
import { evaluateFit, wornFrom } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { readPobItem, toClipboard } from "@/web/gloam/pob";
import { setTiers } from "@/web/gloam/tiers";

const parse = (text: string) => {
  const r = parseClipboard(text);
  if (r.isErr()) throw new Error(JSON.stringify(r.error));
  return r.value;
};
const PHYS = `{ Prefix Modifier "Heavy" (Tier: 6) — Damage, Physical, Attack }
60(55-64)% increased Physical Damage`;
const COLD = `{ Prefix Modifier "Frozen" (Tier: 6) — Damage, Elemental, Cold, Attack }
Adds 20(18-22) to 40(36-42) Cold Damage`;
const BONUS = `{ Suffix Modifier "of Ire" (Tier: 5) — Damage, Attack, Critical }
+12(10-14)% to Critical Damage Bonus`;
const dagger = (quality: number, tail = "") => `Item Class: Daggers
Rarity: Rare
Grim Fang
Glass Shank
--------
${quality ? `Quality: +${quality}% (augmented)\n` : ""}Physical Damage: 20-40 (augmented)
Cold Damage: 20-40 (augmented)
Critical Hit Chance: 15.00%
Attacks per Second: 2.00 (augmented)
--------
Item Level: 78
--------
${PHYS}
${COLD}
${BONUS}${tail}`;

beforeAll(() => {
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});
beforeEach(async () => {
  setupTests();
  await init("en");
});

const plain = { scale: 1, boost: 1, known: false };
const w = (phys: number) => ({ phys, ele: 0, aps: 2, crit: 0, bonus: 0 });
const worn = (
  slot: string,
  damage?: ReturnType<typeof w>,
  category = "Dagger",
) => ({
  slot,
  damage,
  category,
  mods: [],
});

describe("dagger damage", () => {
  it("reads the game's numbers and puts quality at 20%", () => {
    expect(damageOf(parse(dagger(0)))).toMatchObject({
      phys: 36,
      ele: 30,
      aps: 2,
      crit: 15,
      bonus: 12,
    });
    expect(damageOf(parse(dagger(20)))!.phys).toBeCloseTo(30);
    // a corrupted one keeps what it has
    expect(
      damageOf(parse(dagger(0, "\n--------\nCorrupted")))!.phys,
    ).toBeCloseTo(30);
  });
  it("counts crits into the damage a second", () => {
    const d = damageOf(parse(dagger(0)))!;
    // 66 a hit, 2 a second, 15% of them for 112% more
    expect(perSecond(d, plain)).toBeCloseTo(66 * 2 * (1 + 0.15 * 1.12));
    expect(
      perSecond({ ...d, crit: 80 }, { scale: 2, boost: 1, known: true }),
    ).toBeCloseTo(66 * 2 * (1 + 2.12 - 1));
  });
  it("works out an imported dagger the same as the game's own text", () => {
    // Glass Shank: 4-7 physical, 15% crit, 1.85 attacks a second
    const pob = readPobItem(`Rarity: RARE
Grim Fang
Glass Shank
Item Level: 78
Quality: 20
Implicits: 0
Adds 10 to 20 Physical Damage
100% increased Physical Damage
Adds 20 to 40 Cold Damage
10% increased Attack Speed
20% increased Critical Hit Chance
+12% to Critical Damage Bonus`)!;
    const d = damageOf(parse(toClipboard(pob)!))!;
    expect(d.phys).toBeCloseTo((5.5 + 15) * 2 * 1.2);
    expect(d.ele).toBeCloseTo(30);
    expect(d.aps).toBeCloseTo(1.85 * 1.1);
    expect(d.crit).toBeCloseTo(18);
    expect(d.bonus).toBe(12);
  });
  it("halves the gain when the other hand stays the same", () => {
    const rows = compareWeapons(
      w(120),
      "Dagger",
      [
        worn("Set I main hand", w(100)),
        worn("Set I off hand", w(100)),
        worn("Set II main hand", w(200)),
        worn("Belt"),
        worn("Set II off hand", w(1), "Spear"),
      ].slice(0, 4),
      plain,
    );
    expect(rows.map((r) => r.slot)).toEqual([
      "Set I main hand",
      "Set I off hand",
      "Set II main hand",
    ]);
    expect(rows[0].alone).toBeCloseTo(0.2);
    expect(rows[0].more).toBeCloseTo(0.1);
    expect(rows[2].more).toBeCloseTo(-0.4);
    // the dagger in set I is no partner for one in set II
    expect(rows[2].two).toBe(false);
  });
  it("takes your own crit from the import, and only then", () => {
    const using = [{ ...w(1), crit: 15, bonus: 12 }];
    expect(critFrom({ CritChance: 45, CritMultiplier: 3.5 }, using)).toEqual({
      scale: 3,
      // 250% in all, of which 112% comes from the start and the weapon
      boost: 250 / 112,
      known: true,
    });
    expect(critFrom(undefined, using).known).toBe(false);
    expect(critFrom({ CritChance: 45, CritMultiplier: 3.5 }, []).known).toBe(
      false,
    );
  });
  it("gives two weapons of different speed the time they take", () => {
    // 10 a hit at 1 a second, 10 at 3: two hits in 1.33 s, as Path of Building has it
    const a = { ...w(10), aps: 1 };
    const b = { ...w(10), aps: 3 };
    expect(perSecondOfTwo(a, b, plain)).toBeCloseTo(15);
    expect(perSecondOfTwo(a, a, plain)).toBeCloseTo(perSecond(a, plain));
  });
  it("scales the weapon's crit bonus with yours", () => {
    const c = { scale: 1, boost: 2, known: true };
    const s = stepsOf({ ...w(100), crit: 50, bonus: 20 }, c);
    expect(s.bonus).toBe(240);
    expect(s.average).toBeCloseTo(100 * (1 + 0.5 * 2.4));
  });
  it("counts skill levels for both hands", () => {
    const rows = compareWeapons(
      { ...w(100), levels: 3 },
      "Dagger",
      [worn("Set I main hand", w(100)), worn("Set I off hand", w(100))],
      plain,
    );
    expect(rows[0].more).toBeCloseTo(1.05 ** 3 - 1);
  });
  it("counts runes and chaos damage", () => {
    const pob = readPobItem(`Rarity: RARE
Grim Fang
Glass Shank
Item Level: 78
Quality: 20
Sockets: S
Rune: Iron Rune
Implicits: 1
{rune}16% increased Physical Damage
100% increased Physical Damage`)!;
    const d = damageOf(parse(toClipboard(pob)!))!;
    expect(d.phys).toBeCloseTo(5.5 * 2.16 * 1.2);
    const chaos = dagger(20).replace(
      "Critical Hit",
      "Chaos Damage: 10-30 (augmented)\nCritical Hit",
    );
    expect(stepsOf(damageOf(parse(chaos))!, plain).hit).toBeCloseTo(80);
  });
  it("reads other weapons and leaves out the ones that cast", () => {
    const mace = dagger(20)
      .replace("Daggers", "One Hand Maces")
      .replace("Glass Shank", "Wooden Club");
    expect(damageOf(parse(mace))!.phys).toBeCloseTo(30);
  });
  it("doesn't call a weapon that hits softer an upgrade", () => {
    const text = (phys: string, mods: string) => `Item Class: Daggers
Rarity: Rare
Grim Fang
Glass Shank
--------
Quality: +20% (augmented)
Physical Damage: ${phys} (augmented)
Critical Hit Chance: 15.00%
Attacks per Second: 2.00
--------
Item Level: 78
--------
${mods}`;
    const cfg = defaultGloam();
    const strong = parse(text("100-200", BONUS));
    cfg.worn = [wornFrom(strong, "Set I main hand")];
    const pretty = parse(text("20-40", `${PHYS}\n${COLD}\n${BONUS}`));
    const fit = evaluateFit(pretty, cfg);
    expect(fit.score).toBeGreaterThan(fit.wornScore!);
    expect(fit.damage).toBeLessThan(-0.5);
    expect(fit.upgrade).toBe(false);
    cfg.worn = [wornFrom(pretty, "Set I main hand")];
    // and one that hits far harder still has to keep most of what you want
    expect(evaluateFit(strong, cfg).damage).toBeGreaterThan(1);
  });
  it("ranks runes by what they add to a hit", () => {
    const SHOP = { level: 80, budget: 20 };
    // 60 physical at 20% quality and no increase: 50 bare
    expect(runesFor(w(60), 0, SHOP)[0].rune).toBe("Greater Storm Rune");
    expect(
      runesFor(w(60), 0, SHOP).find((r) => r.rune === "Greater Iron Rune")!
        .adds,
    ).toBeCloseTo(10.8);
    expect(runesFor(w(120), 0, SHOP)[0].rune).toBe("Greater Iron Rune");
    expect(runesFor(w(120), 100, SHOP)[0].rune).toBe("Greater Storm Rune");
  });
  it("leaves everything that isn't a dagger alone", () => {
    expect(
      damageOf(
        parse(`Item Class: Rings
Rarity: Normal
Sapphire Ring
--------
Item Level: 78`),
      ),
    ).toBeNull();
  });
});

describe("a weapon while the whole build isn't worked out", () => {
  it("is held against its own kind and not the odd one in the other set", () => {
    const cfg = defaultGloam();
    const one = wornFrom(parse(dagger(0)), "Set I main hand");
    cfg.worn = [
      { ...one, name: "Own", damage: { ...one.damage!, phys: 10, ele: 5 } },
      { ...one, ...worn("Set II main hand", w(1), "Spear"), name: "Odd" },
    ];
    const fit = evaluateFit(parse(dagger(20, "\n--------\nCorrupted")), cfg);
    expect(fit.slot).toBe("Set I main hand");
  });
});
