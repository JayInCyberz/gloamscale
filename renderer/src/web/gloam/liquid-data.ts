// Made by tools/make-liquids.py from poe2db.tw, don't edit by hand.
type Side = "p" | "s";
/** Liquid Emotion: [jewel, side, the line it puts there] */
export const LIQUIDS: Record<string, Array<[string, Side, string]>> = {
  "Diluted Liquid Ire": [
    ["Ruby", "p", "(12-18)% increased Armour"],
    ["Emerald", "p", "(12-18)% increased Evasion Rating"],
    ["Sapphire", "p", "(12-18)% increased maximum Energy Shield"],
  ],
  "Diluted Liquid Guilt": [
    ["Ruby", "p", "(8-12)% increased Fire Damage"],
    ["Emerald", "p", "(8-12)% increased Lightning Damage"],
    ["Sapphire", "p", "(8-12)% increased Cold Damage"],
  ],
  "Diluted Liquid Greed": [
    ["Ruby", "p", "(8-12)% increased Global Physical Damage"],
    ["Emerald", "p", "(8-12)% increased Elemental Damage"],
    ["Sapphire", "p", "(8-12)% increased Chaos Damage"],
  ],
  "Liquid Paranoia": [
    ["Ruby", "p", "(8-12)% increased Attack Damage"],
    ["Emerald", "s", "(2-4)% increased Attack Speed"],
    ["Sapphire", "s", "(2-4)% increased Cast Speed"],
  ],
  "Liquid Envy": [
    ["Ruby", "s", "(4-6)% of Skill Mana Costs Converted to Life Costs"],
    ["Emerald", "s", "(3-5)% increased Cooldown Recovery Rate"],
    ["Sapphire", "p", "(8-12)% increased Spell Damage"],
  ],
  "Liquid Disgust": [
    ["Ruby", "s", "(6-9)% increased Life Regeneration rate"],
    ["Emerald", "s", "Recover (1-2)% of maximum Life on Kill"],
    ["Sapphire", "s", "Recover (1-2)% of maximum Mana on Kill"],
  ],
  "Liquid Despair": [
    ["Ruby", "s", "Gain 1 Rage on Melee Hit"],
    ["Emerald", "p", "(8-12)% increased Magnitude of Ailments you inflict"],
    ["Sapphire", "s", "(6-9)% increased Skill Effect Duration"],
  ],
  "Concentrated Liquid Fear": [
    ["Ruby", "s", "(12-18)% increased Critical Damage Bonus"],
    ["Emerald", "s", "(12-18)% increased Critical Damage Bonus"],
    ["Sapphire", "s", "(12-18)% increased Critical Damage Bonus"],
  ],
  "Concentrated Liquid Suffering": [
    ["Ruby", "p", "+(1-2) to Maximum Rage"],
    ["Emerald", "s", "(1-2)% increased Movement Speed"],
    ["Sapphire", "p", "(4-6)% increased Area of Effect"],
  ],
  "Concentrated Liquid Isolation": [
    ["Ruby", "s", "+1% to Maximum Fire Resistance"],
    ["Emerald", "s", "+1% to Maximum Lightning Resistance"],
    ["Sapphire", "s", "+1% to Maximum Cold Resistance"],
    ["Diamond", "s", "+1% to Maximum Chaos Resistance"],
  ],
  "Potent Liquid Melancholy": [
    [
      "Ruby",
      "s",
      "Debilitate Enemies on Hit while you have an Emerald and a Sapphire socketed in your tree",
    ],
    [
      "Emerald",
      "s",
      "Blind Enemies on Hit while you have a Ruby and a Sapphire socketed in your tree",
    ],
    [
      "Sapphire",
      "s",
      "Inflict Elemental Exposure on Hit while you have a Ruby and an Emerald socketed in your tree",
    ],
  ],
  "Potent Liquid Ferocity": [
    ["Ruby", "p", "(40-60)% increased Effect of Suffixes"],
    ["Ruby", "s", "(40-60)% increased Effect of Prefixes"],
    ["Emerald", "p", "(40-60)% increased Effect of Suffixes"],
    ["Emerald", "s", "(40-60)% increased Effect of Prefixes"],
    ["Sapphire", "p", "(40-60)% increased Effect of Suffixes"],
    ["Sapphire", "s", "(40-60)% increased Effect of Prefixes"],
    ["Diamond", "p", "(40-60)% increased Effect of Suffixes"],
    ["Diamond", "s", "(40-60)% increased Effect of Prefixes"],
  ],
  "Potent Liquid Contempt": [
    ["Ruby", "p", "+1 Suffix Modifier allowed"],
    ["Ruby", "s", "+1 Prefix Modifier allowed"],
    ["Emerald", "p", "+1 Suffix Modifier allowed"],
    ["Emerald", "s", "+1 Prefix Modifier allowed"],
    ["Sapphire", "p", "+1 Suffix Modifier allowed"],
    ["Sapphire", "s", "+1 Prefix Modifier allowed"],
    ["Diamond", "p", "+1 Suffix Modifier allowed"],
    ["Diamond", "s", "+1 Prefix Modifier allowed"],
  ],
};
/** [side, lines] of what only a Preserved Cranium brings, the same on every jewel */
export const CRANIUM: Array<[Side, string[]]> = [
  [
    "p",
    [
      "(4-8)% increased Warcry Buff Effect",
      "(5-10)% increased Damage with Warcries",
    ],
  ],
  ["p", ["(5-10)% increased Armour", "(4-8)% increased Totem Damage"]],
  ["p", ["(5-10)% increased Evasion Rating", "(4-8)% increased Totem Damage"]],
  [
    "p",
    [
      "(5-10)% increased maximum Energy Shield",
      "(4-8)% increased Totem Damage",
    ],
  ],
  [
    "p",
    [
      "(4-8)% increased Fire Damage",
      "Damage Penetrates (4-7)% Fire Resistance",
    ],
  ],
  [
    "p",
    [
      "(4-8)% increased Lightning Damage",
      "Damage Penetrates (4-7)% Lightning Resistance",
    ],
  ],
  [
    "p",
    [
      "(4-8)% increased Cold Damage",
      "Damage Penetrates (4-7)% Cold Resistance",
    ],
  ],
  [
    "p",
    [
      "Companions deal (5-10)% increased Damage",
      "Companions have (5-10)% increased maximum Life",
    ],
  ],
  [
    "p",
    [
      "(4-8)% increased Global Physical Damage",
      "Break (4-8)% increased Armour",
    ],
  ],
  [
    "p",
    [
      "(4-8)% increased Elemental Damage",
      "(4-8)% increased Magnitude of Ailments you inflict",
    ],
  ],
  [
    "p",
    ["(4-8)% increased Chaos Damage", "(3-6)% increased Withered Magnitude"],
  ],
  [
    "p",
    [
      "Minions have (4-8)% increased maximum Life",
      "Minions have (3-6)% increased Area of Effect",
    ],
  ],
  [
    "p",
    [
      "(8-15)% increased Presence Area of Effect",
      "Aura Skills have (2-4)% increased Magnitudes",
    ],
  ],
  ["p", ["(4-8)% increased Exposure Effect"]],
  ["p", ["(10-20)% increased Magnitude of Abyssal Wasting you inflict"]],
  ["p", ["(5-10)% increased Evasion Rating", "(4-8)% increased Thorns damage"]],
  ["p", ["(4-8)% increased Spell Damage", "(5-10)% increased Armour"]],
  ["p", ["(4-8)% increased Spell Damage", "(5-10)% increased Evasion Rating"]],
  [
    "p",
    [
      "(4-8)% increased Spell Damage",
      "(5-10)% increased maximum Energy Shield",
    ],
  ],
  ["p", ["(5-10)% increased Armour", "(4-8)% increased Attack Damage"]],
  ["p", ["(5-10)% increased Evasion Rating", "(4-8)% increased Attack Damage"]],
  [
    "p",
    [
      "(5-10)% increased maximum Energy Shield",
      "(4-8)% increased Attack Damage",
    ],
  ],
  ["p", ["(5-10)% increased Armour", "Minions deal (4-8)% increased Damage"]],
  [
    "p",
    [
      "(5-10)% increased Evasion Rating",
      "Minions deal (4-8)% increased Damage",
    ],
  ],
  [
    "p",
    [
      "(5-10)% increased maximum Energy Shield",
      "Minions deal (4-8)% increased Damage",
    ],
  ],
  ["p", ["(5-10)% increased Armour", "(4-8)% increased Thorns damage"]],
  [
    "p",
    [
      "(5-10)% increased maximum Energy Shield",
      "(4-8)% increased Thorns damage",
    ],
  ],
  ["s", ["(1-2)% increased Strength"]],
  ["s", ["(1-2)% increased Dexterity"]],
  ["s", ["(1-2)% increased Intelligence"]],
];
