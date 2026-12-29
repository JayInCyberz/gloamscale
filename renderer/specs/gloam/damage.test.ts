import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  compareDaggers,
  critFrom,
  damageOf,
  perSecond,
} from "@/web/gloam/damage";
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

const plain = { scale: 1, bonus: 100, known: false };
const w = (phys: number) => ({ phys, ele: 0, aps: 2, crit: 0, bonus: 0 });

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
      perSecond({ ...d, crit: 80 }, { scale: 2, bonus: 100, known: true }),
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
    const rows = compareDaggers(
      w(120),
      [
        { slot: "Set I main hand", damage: w(100) },
        { slot: "Set I off hand", damage: w(100) },
        { slot: "Set II main hand", damage: w(200) },
        { slot: "Belt" },
      ],
      plain,
    );
    expect(rows.map((r) => r.slot)).toEqual([
      "Set I main hand",
      "Set I off hand",
      "Set II main hand",
    ]);
    expect(rows[0].more).toBeCloseTo(0.2);
    expect(rows[0].pair).toBeCloseTo(0.1);
    expect(rows[2].more).toBeCloseTo(-0.4);
    // the dagger in set I is no partner for one in set II
    expect(rows[2].pair).toBeNull();
  });
  it("takes your own crit from the import, and only then", () => {
    const using = [{ ...w(1), crit: 15, bonus: 12 }];
    expect(critFrom({ CritChance: 45, CritMultiplier: 3.5 }, using)).toEqual({
      scale: 3,
      bonus: 238,
      known: true,
    });
    expect(critFrom(undefined, using).known).toBe(false);
    expect(critFrom({ CritChance: 45, CritMultiplier: 3.5 }, []).known).toBe(
      false,
    );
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
