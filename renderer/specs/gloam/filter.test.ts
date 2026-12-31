import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import {
  countMods,
  countTypes,
  fits,
  modName,
  noFilter,
  rollOf,
  Thing,
} from "@/web/gloam/filter";
import { orderOf, typeOfItem } from "@/web/gloam/item-type";

const list: Thing[] = [
  {
    name: "Dusk Clasp, Heavy Belt",
    type: "Belts",
    mods: ["+90 to maximum Life", "+34% to Cold Resistance"],
    also: "2 divine",
  },
  {
    name: "Rage Cord, Rawhide Belt",
    type: "Belts",
    mods: ["+12% to Cold Resistance"],
    also: "1 exalted",
  },
  { name: "Beast Veil, Hunter Hood", type: "Helmets", also: "1 exalted" },
];
const hits = (f: object) =>
  list.filter((t) => fits(t, { ...noFilter(), ...f })).length;

describe("filtering a list", () => {
  it("needs every word, in the name, type, mods or price", () => {
    expect(hits({ text: "belt" })).toBe(2);
    expect(hits({ text: "belt life" })).toBe(1);
    expect(hits({ text: "helmet exalted" })).toBe(1);
    expect(hits({ text: "boots" })).toBe(0);
  });
  it("goes by type, mod and the least roll", () => {
    expect(hits({ type: "Belts" })).toBe(2);
    expect(hits({ mod: "Cold Resistance" })).toBe(2);
    expect(hits({ mod: "Cold Resistance", least: 30 })).toBe(1);
  });
  it("counts what is left to pick", () => {
    const f = { ...noFilter(), mod: "Cold Resistance" };
    expect(countTypes(list, f, orderOf)).toEqual([{ type: "Belts", count: 2 }]);
    expect(countTypes(list, noFilter(), orderOf).map((t) => t.type)).toEqual([
      "Helmets",
      "Belts",
    ]);
    expect(countMods(list, noFilter())).toEqual([
      { mod: "Cold Resistance", count: 2 },
      { mod: "maximum Life", count: 1 },
    ]);
  });
  it("names a mod without its roll", () => {
    expect(modName("25% increased Movement Speed")).toBe(
      "increased Movement Speed",
    );
    expect(modName("Adds 4 to 10 Cold Damage")).toBe("Adds Cold Damage");
    expect(modName("+34(30-35)% to Cold Resistance")).toBe("Cold Resistance");
    expect(rollOf("Adds 4 to 10 Cold Damage")).toBe(7);
  });
});

describe("the type of an item", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it.each([
    ["Dusk Clasp, Heavy Belt", undefined, "Belts"],
    ["Beast Veil", "Hunter Hood", "Helmets"],
    ["Storm Stride, Bladed Shoes", undefined, "Boots"],
    ["Honed Cinquedea of Skill", undefined, "Daggers"],
    ["Mageblood", undefined, "Belts"],
    ["Waystone (Tier 15)", undefined, "Waystones"],
    ["Exalted Orb ×3", undefined, "Currency"],
    ["Omen of Whittling", undefined, "Omens"],
    ["Greater Iron Rune", undefined, "Runes and cores"],
    ["my old ring", undefined, "Rings"],
    ["something", undefined, "Other"],
  ])("%s", (name, art, type) => {
    expect(typeOfItem(name, art)).toBe(type);
  });
});
