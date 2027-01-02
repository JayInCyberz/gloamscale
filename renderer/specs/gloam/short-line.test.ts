import { describe, expect, it } from "vitest";
import { shortLine } from "@/web/gloam/aim";

describe("a mod's name in a list", () => {
  it.each([
    ["Leeches 7.2% of Physical Damage as Life", "Life leech"],
    ["Leech (5-6)% of Physical Attack Damage as Mana", "Mana leech"],
    ["Gain 20% of Damage as Extra Lightning Damage", "Extra Lightning Damage"],
    [
      "Allies in your Presence deal 9 to 14 added Attack Physical Damage",
      "Allies: added Attack Physical Damage",
    ],
    [
      "Allies in your Presence have +12% to all Elemental Resistances",
      "Allies: all Elemental Resistances",
    ],
    ["30% reduced Attribute Requirements", "reduced Attribute Requirements"],
    ["+2 to Level of all Spell Skills", "Level of all Spell Skills"],
    ["Adds 3 to 7 Cold Damage", "Added Cold Damage"],
  ])("%s", (line, name) => expect(shortLine(line)).toBe(name));
});
