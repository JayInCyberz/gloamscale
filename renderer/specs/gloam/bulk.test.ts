import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { evaluateFit, scoreMods, wornFrom } from "@/web/gloam/build";
import {
  armourTakes,
  bulkAfter,
  bulkIn,
  bulkOf,
  evadeChance,
  retop,
  withTop,
} from "@/web/gloam/bulk";
import { defaultGloam } from "@/web/gloam/config";
import { versusWorn } from "@/web/gloam/sheet";
import { esIn, gainOf, type Me } from "@/web/gloam/gains";
import { whatIf } from "@/web/gloam/whatif";

beforeAll(async () => {
  setupTests();
  await init("en");
});

const boots = (top: string, mod = "+20 to Dexterity") =>
  parseClipboard(
    `Item Class: Boots\nRarity: Rare\nDoom Trail\nRawhide Boots\n--------\n${top}\n--------\nItem Level: 80\n--------\n{ Suffix Modifier "X" (Tier: 3) }\n${mod}`,
  )._unsafeUnwrap();
const NONE = { armour: 0, evasion: 0, shield: 0 };

describe("the numbers at the top of a piece", () => {
  it("are read, and a plus to shield on armour isn't counted twice", () => {
    const b = boots("Energy Shield: 120", "+40 to maximum Energy Shield");
    expect(bulkOf(b.rawText)).toEqual({ ...NONE, shield: 120 });
    expect(bulkIn(b.rawText, scoreMods(b), esIn).shield).toBe(120);
    expect(bulkOf("Evasion Rating: 300\nArmour: 20")).toEqual({
      ...NONE,
      evasion: 300,
      armour: 20,
    });
  });
  it("grow with your tree as far as your sums say", () => {
    const at = (evasion: number) => [{ ...NONE, evasion }];
    const has = bulkAfter({ Evasion: 3000 }, at(1000), at(200), at(300));
    expect(has.to.evasion).toBe(3300);
    // a kind your gear has none of isn't raised by your tree
    const armour = { ...NONE, armour: 100 };
    expect(
      bulkAfter({ Armour: 0 }, at(1000), at(200), [armour]).to.armour,
    ).toBe(100);
  });
  it("turn into chances as the engine has them", () => {
    // real builds at level 91 and 98: 52% and 80%
    expect(evadeChance(10439, 91)).toBeCloseTo(0.51, 1);
    expect(armourTakes(28208, 98)).toBeCloseTo(0.8, 1);
  });
  it("count for how long you survive", () => {
    const me: Me = {
      res: { fire: 75, cold: 75, lightning: 75, chaos: 20 },
      level: 84,
      stats: { Life: 1500, Evasion: 2000, EnergyShield: 0 },
      worn: [wornFrom(boots("Evasion Rating: 200"), "Boots")],
    };
    const gain = (text: string) => {
      const b = boots(text);
      return gainOf(me, "Boots", scoreMods(b), null, b.rawText).survival!;
    };
    expect(gain("Evasion Rating: 400")).toBeGreaterThan(0.05);
    expect(gain("Evasion Rating: 200")).toBe(0);
    expect(gain("Evasion Rating: 50")).toBeLessThan(-0.03);
    const swap = whatIf(
      me,
      { Boots: wornFrom(boots("Evasion Rating: 400"), "Boots") },
      false,
    );
    expect(swap.lines).toContainEqual({
      label: "Evasion",
      from: 2000,
      to: 3200,
      unit: "",
    });
  });
});

it("stand in the table next to what you wear, not their percent", () => {
  const now = boots("Evasion Rating: 412", "65% increased Evasion Rating");
  const cfg = {
    ...defaultGloam(),
    worn: [wornFrom(boots("Evasion Rating: 90"), "Boots")],
  };
  const rows = versusWorn(now, cfg, evaluateFit(now, cfg));
  expect(rows).toContainEqual({ label: "Evasion", was: 90, now: 412 });
});

describe("the numbers of a piece with other mods", () => {
  const was =
    "Quality: +20%\nEvasion Rating: 360\n--------\n+50 to Evasion Rating\n100% increased Evasion Rating";
  it("go by its base, quality and mods", () => {
    // 100 on the base
    expect(bulkOf(retop(was, was)).evasion).toBe(360);
    const less = was.replace("\n100% increased Evasion Rating", "");
    expect(bulkOf(retop(was, less)).evasion).toBe(180);
    const more = `${was}\n50% increased Armour and Evasion`;
    expect(bulkOf(retop(was, more)).evasion).toBe(450);
  });
});

it("come from the base where a text has none", () => {
  const text = withTop("125% increased Evasion Rating", { ev: [190, 198] });
  expect(bulkOf(text)).toEqual({ ...NONE, evasion: 437 });
  expect(withTop(text, { ev: [1, 1] })).toBe(text);
  expect(withTop("+5 to Strength", undefined)).toBe("+5 to Strength");
});

it("are raised by an amulet, but not by what holds now and then", () => {
  const raises = (text: string) =>
    bulkIn("Rarity: Rare", [{ text, value: 30 } as never], () => 0).raises;
  expect(raises("30% increased Armour, Evasion and Energy Shield")).toEqual({
    armour: 30,
    evasion: 30,
    shield: 30,
  });
  expect(raises("30% increased Evasion Rating")).toEqual({
    ...NONE,
    evasion: 30,
  });
  expect(
    raises("30% increased Evasion Rating if you've Dodge Rolled Recently"),
  ).toEqual(NONE);
});
