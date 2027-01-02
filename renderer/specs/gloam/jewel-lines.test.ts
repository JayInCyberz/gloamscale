import { expect, it } from "vitest";
import { linesOf } from "@/web/gloam/line-gains";

const jewel = (enchant: string, mods: string) => `Item Class: Jewels
Rarity: Rare
Ghoul Spark
Emerald
--------
Item Level: 78
${enchant ? `--------\n${enchant}\n` : ""}--------
${mods}
--------
Place into an allocated Jewel Socket on the Passive Skill Tree.
--------
Corrupted`;

it("reads a corrupted jewel whole, with what the Vaal Orb put on it", () => {
  const mods = `{ Prefix Modifier "Deadly" (Tier: 1) }
11(9-12)% increased Damage with Daggers
{ Suffix Modifier "of Alacrity" (Tier: 1) }
3(2-4)% increased Attack Speed (desecrated)`;
  const own = [
    "11% increased Damage with Daggers",
    "3% increased Attack Speed",
  ];
  expect(linesOf(jewel("", mods))).toEqual(own);
  expect(
    linesOf(jewel("+5(3-7)% to Chaos Resistance (enchant)", mods)),
  ).toEqual(["+5% to Chaos Resistance", ...own]);
});
