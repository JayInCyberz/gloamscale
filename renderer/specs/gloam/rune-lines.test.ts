import { beforeAll, describe, expect, it } from "vitest";
import { init, ITEM_BY_REF, ITEMS_ITERATOR } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { buildEditorItems } from "@/parser/augment-builder";
import { defaultGloam } from "@/web/gloam/build";
import { runeFit } from "@/web/gloam/rune-fit";
import { useAugment } from "@/web/price-check/item-editor/augment";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const piece = (kind: string, base: string, prop: string, rune = "") =>
  parseClipboard(`Item Class: ${kind}
Rarity: Rare
Dire Step
${base}
--------
${prop}
--------
Sockets: S 
--------
Item Level: 78
--------${rune}
{ Prefix Modifier "Hale" (Tier: 3) }
+40 to maximum Life`)._unsafeUnwrap();
const HELMET = ["Helmets", "Avian Mask", "Evasion Rating: 30"] as const;
const augment = (name: string) => ITEM_BY_REF("ITEM", name)![0];

/** what the trade search would look for with this rune put in */
function putIn(item: ReturnType<typeof piece>, name: string) {
  const [e] = buildEditorItems([augment(name)], item.category!);
  useAugment(item, e, 0);
  return item.newMods
    .filter((m) => m.info.type === "added-rune")
    .flatMap((m) => m.stats.map((s) => [s.stat.ref, s.roll?.value]));
}

describe("a rune put into an item you check", () => {
  it("gives life a second as the game counts it", () => {
    expect(putIn(piece(...HELMET), "Greater Rebirth Rune")).toEqual([
      ["Regenerate #% of maximum Life per second", 0.45],
    ]);
  });
  it("gives all lines their own numbers", () => {
    expect(putIn(piece(...HELMET), "Legacy of Erian's Cobble")).toHaveLength(8);
    const wand = piece("Wands", "Withered Wand", "Requires: Level 10");
    expect(putIn(wand, "Idol of the Pharisee").map((s) => s[1])).toEqual([
      2, -30,
    ]);
  });
  it("reads the ward runes too", () => {
    expect(putIn(piece(...HELMET), "Ward Rune")).toEqual([
      ["# to maximum Runic Ward", 20],
    ]);
  });
  it("reads every one of them", () => {
    const unread: string[] = [];
    for (const a of ITEMS_ITERATOR('"augment":')) {
      const item = piece(...HELMET);
      const [e] = buildEditorItems([a], item.category!);
      if (e && !putIn(item, a.refName).length) unread.push(a.refName);
    }
    expect(unread).toEqual([]);
  });
  it("knows the rune by what it gives", () => {
    const item = piece(
      ...HELMET,
      "\nRegenerate 0.45% of maximum Life per second (rune)\n--------",
    );
    expect(item.augmentSockets?.augments.map((a) => a?.refName)).toEqual([
      "Greater Rebirth Rune",
    ]);
  });
});
describe("a rune on your screen", () => {
  const cfg = () => {
    const c = defaultGloam();
    c.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    return c;
  };
  const fit = (name: string) => runeFit(augment(name).augment, cfg());
  it("is praised for what you lack", () => {
    expect(fit("Greater Storm Rune")?.text).toBe(
      "+18% to Lightning Resistance on armour",
    );
  });
  it("isn't praised for thorns, a focus or a fixed chance", () => {
    for (const name of [
      "Legacy of Briarpatch",
      "Legacy of Northpaw",
      "Atmohua's Soul Core of Retreat",
    ])
      expect(fit(name), name).toBeNull();
  });
  it("counts runes of several lines, and none that take something away", () => {
    expect(fit("Legacy of Erian's Cobble")!.points).toBeGreaterThan(2);
    expect(fit("Rune of the Prism")).toBeNull();
  });
});
