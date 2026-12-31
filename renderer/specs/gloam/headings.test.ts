import { beforeEach, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { scoreMods } from "@/web/gloam/build";
import { isItemText, withHeadings, withNote } from "@/web/gloam/pob";
import { setupTests } from "../vitest.setup";

beforeEach(async () => {
  setupTests();
  await init("en");
});
const RING = `Item Class: Rings
Rarity: Rare
Rune Coil
Sapphire Ring
--------
Requires: Level 60
--------
Item Level: 70
--------
+25% to Cold Resistance (implicit)
--------
+94 to maximum Life
+31% to Cold Resistance
+21% to Chaos Resistance
--------
Note: ~price 3 exalted`;
const read = (text: string) => {
  const p = parseClipboard(withHeadings(text));
  if (!p.isOk()) throw new Error(p.error);
  return scoreMods(p.value).map((m) => [m.key, m.value]);
};

it("reads a plain copy like an advanced one", () => {
  const all = [
    ["coldRes", 25],
    ["life", 94],
    ["coldRes", 31],
    ["chaosRes", 21],
  ];
  expect(read(RING)).toEqual(all);
  expect(read(RING.replace(/\n/g, "\r\n"))).toEqual(all);
});
it("leaves an advanced copy and other text alone", () => {
  const made = withHeadings(RING);
  expect(withHeadings(made)).toBe(made.trim());
  expect(withHeadings("hello")).toBe("hello");
});
it("takes the item's own block, not its runes", () => {
  const boots = RING.replace("Rings", "Boots")
    .replace("Sapphire Ring", "Rawhide Boots")
    .replace(
      "+25% to Cold Resistance (implicit)",
      "+12% to Fire Resistance (rune)",
    );
  expect(read(boots)).toEqual([
    ["life", 94],
    ["coldRes", 31],
    ["chaosRes", 21],
  ]);
});
it("tells an item from any other text on a paste", () => {
  expect(isItemText(RING)).toBe(true);
  expect(isItemText("\r\n" + RING.split("\n").slice(1).join("\r\n"))).toBe(
    true,
  );
  expect(isItemText("eNrtXN1z2ziSfx79FSxt7b3kxh")).toBe(false);
  expect(isItemText("What Rarity: Rare means")).toBe(false);
});
it("puts what the seller asks on a pasted item, once", () => {
  const once = withNote(RING, "~b/o 5 chaos");
  expect(once.match(/Note:/g)).toHaveLength(1);
  expect(withNote(once, "~b/o 5 chaos")).toBe(once);
  const p = parseClipboard(withHeadings(once));
  expect(p.isOk() && p.value.note).toBe("~b/o 5 chaos");
  expect(read(once)).toEqual(read(RING));
  // without one on it
  const bare = RING.split("\n--------\nNote")[0];
  expect(withNote(bare, "~b/o 5 chaos")).toBe(once);
});
