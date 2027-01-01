import { beforeAll, describe, expect, it } from "vitest";
import { init, ITEMS_ITERATOR } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { runeLines } from "@/web/gloam/rune-lines";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const KINDS = [
  ["Boots", "Rawhide Boots", "Evasion Rating: 30", "Boots"],
  ["Helmets", "Avian Mask", "Evasion Rating: 30", "Helmet"],
  ["Body Armours", "Leather Vest", "Evasion Rating: 30", "Body Armour"],
  ["Gloves", "Suede Bracers", "Evasion Rating: 30", "Gloves"],
  ["Wands", "Withered Wand", "Requires: Level 10", "Wand"],
  [
    "Daggers",
    "Glass Shank",
    "Physical Damage: 4-10\nCritical Hit Chance: 12.00%\nAttacks per Second: 1.50",
    "Dagger",
  ],
] as const;
function runesOf(kind: readonly string[], lines: string[], sockets = "S S ") {
  const s = parseClipboard(`Item Class: ${kind[0]}
Rarity: Rare
Dire Step
${kind[1]}
--------
${kind[2]}
--------
Sockets: ${sockets}
--------
Item Level: 78
--------
${lines.map((l) => `${l.trim()} (rune)`).join("\n")}
--------
{ Prefix Modifier "Hale" (Tier: 3) }
+40 to maximum Life`)._unsafeUnwrap().augmentSockets!;
  return {
    names: s.augments.flatMap((a) => a?.refName ?? []),
    empty: s.empty,
  };
}
const VEST = KINDS[2];

describe("the runes in a piece", () => {
  it("are named by what they give", () => {
    // two that give the same, or a line the list words in another way
    const SAME = /Vizoma|Jiquani's Thesis|Greymake/;
    const wrong: string[] = [];
    for (const kind of KINDS)
      for (const a of ITEMS_ITERATOR('"augment":')) {
        const lines = runeLines(a.augment, kind[3]);
        if (!lines.length || SAME.test(a.refName)) continue;
        const { names } = runesOf(
          kind,
          lines.flatMap((l) => l.text.split("\n")),
        );
        if (names.join() !== a.refName)
          wrong.push(`${kind[3]}: ${a.refName} read as ${names.join()}`);
      }
    expect(wrong).toEqual([]);
  });
  it("are told apart when two give the same kind of line", () => {
    expect(runesOf(VEST, ["+80 to maximum Mana"])).toEqual({
      names: ["Greater Mind Rune", "Greater Mind Rune"],
      empty: 0,
    });
    expect(
      runesOf(VEST, ["+75 to maximum Life", "+40 to maximum Mana"]).names,
    ).toEqual(["Greater Body Rune", "Greater Mind Rune"]);
  });
  it("fill a socket even when the app doesn't know them", () => {
    expect(runesOf(VEST, ["+41 to maximum Mana"])).toEqual({
      names: [],
      empty: 1,
    });
  });
});
