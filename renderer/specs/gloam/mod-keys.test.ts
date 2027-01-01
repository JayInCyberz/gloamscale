import { describe, expect, it } from "vitest";
import {
  attrIn,
  defaultGloam,
  fitOf,
  givesOf,
  scoreLine,
} from "@/web/gloam/build";

const mod = (ref: string, value = 12) => {
  const line = ref.replace("#", String(value));
  return scoreLine("Rings", false, ref, value, {
    line,
    shown: line,
    second: false,
  });
};
describe("what a mod counts as", () => {
  it("isn't told by a word that means something else here", () => {
    for (const ref of [
      "Hits have #% reduced Critical Hit Chance against you",
      "#% to Thorns Critical Hit Chance",
      "#% increased Damage against Enemies with Fully Broken Armour",
      "Break #% increased Armour",
      "#% increased Energy Shield from Equipped Focus",
      "#% increased Accuracy Rating with Bows",
    ])
      expect(mod(ref).key, ref).toBeNull();
    expect(mod("#% increased Critical Hit Chance").key).toBe("critChance");
    expect(mod("#% increased Armour and Energy Shield").key).toBe("es");
  });
  it("isn't a plain number when it holds only now and then", () => {
    for (const ref of [
      "#% increased Evasion Rating when on Full Life",
      "#% increased Critical Damage Bonus while Shocked",
      "Gain #% of Damage as Extra Cold Damage against Frozen targets",
      "You lose #% of maximum Energy Shield per second",
      "Critical Hits Break # Armour",
      "# to Armour per Strength",
    ])
      expect(mod(ref).key, ref).toBeNull();
    // nearly always so, for those who wear it
    expect(
      mod("Minions deal #% increased Damage if you've Hit Recently").key,
    ).toBe("minionDmg");
    expect(mod("#% increased Evasion Rating").key).toBe("evasion");
  });
  it("counts both attributes of a mod that gives two", () => {
    const two = mod("# to Dexterity and Intelligence");
    expect(attrIn(two, "dex")).toBe(12);
    expect(attrIn(two, "int")).toBe(12);
    expect(attrIn(two, "str")).toBe(0);
    expect(givesOf([two, mod("# to all Attributes", 5)], "dex")).toBe(17);
    const weights = { ...defaultGloam().weights, str: 0, dex: 2, int: 1 };
    expect(fitOf([two], weights, {}, false)).toBeGreaterThan(1);
    const other = mod("# to Strength and Dexterity");
    expect(fitOf([other], { str: 0, int: 3 }, {}, false)).toBe(0);
  });
});
