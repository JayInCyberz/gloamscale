// What a Vaal Orb can do to a piece you wear, and which of its enchantments
// your build wants. The lists are poe2db's "Corrupted Mods" per item class
// (2 January 2027); what can happen is from the Mobalytics and Maxroll guides.
import { ItemCategory } from "@/parser";
import type { GloamConfig, WornItem } from "./config";
import { triedOn } from "./full-damage";
import { both, type Gain } from "./gains";
import { settleRolls } from "./pob";
import { guessOn } from "./sure";

const MODS: Record<string, string[]> = {
  "Body Armour": [
    "(10-20)% reduced Attribute Requirements",
    "(3-5)% additional Physical Damage Reduction",
    "(10-20)% of Damage taken Recouped as Life",
    "(10-20)% of Damage taken Recouped as Mana",
    "+1% to all Maximum Elemental Resistances",
    "+(30-40) to maximum Life",
    "(40-50)% increased Thorns damage",
    "+(13-19)% to Chaos Resistance",
  ],
  "Helmet": [
    "(10-20)% reduced Attribute Requirements",
    "+(1-3)% to Maximum Cold Resistance",
    "+(20-30) to Spirit",
    "+1 to Maximum Power Charges",
    "+(50-100) to Accuracy Rating",
    "(15-25)% increased Life Regeneration rate",
    "(20-30)% increased Mana Regeneration Rate",
    "+1 to Level of all Minion Skills",
  ],
  "Gloves": [
    "(10-20)% reduced Attribute Requirements",
    "Damage Penetrates (10-15)% Fire Resistance",
    "Damage Penetrates (10-15)% Cold Resistance",
    "Damage Penetrates (10-15)% Lightning Resistance",
    "Break (10-15)% increased Armour",
    "(5-10)% increased Quantity of Gold Dropped by Slain Enemies",
    "+1 to Maximum Frenzy Charges",
    "+1 to Level of all Melee Skills",
  ],
  "Boots": [
    "(10-20)% reduced Attribute Requirements",
    "+(20-25)% to Fire Resistance",
    "+(20-25)% to Cold Resistance",
    "+(20-25)% to Lightning Resistance",
    "+(1-3)% to Maximum Lightning Resistance",
    "(3-5)% increased Movement Speed",
    "(20-30)% increased Stun Threshold",
    "(20-30)% increased Freeze Threshold",
    "(20-30)% reduced Slowing Potency of Debuffs on You",
  ],
  "Shield": [
    "(10-20)% reduced Attribute Requirements",
    "(40-50)% increased Thorns damage",
    "(10-15)% increased Block chance",
    "+3% to maximum Block chance",
    "(20-25) Life gained when you Block",
    "(10-15) Mana gained when you Block",
  ],
  "Focus": [
    "(10-20)% reduced Attribute Requirements",
    "+(20-25) to maximum Mana",
    "(20-30)% increased Spell Damage",
  ],
  "Amulet": [
    "Leech 3% of Physical Attack Damage as Life",
    "Leech 2% of Physical Attack Damage as Mana",
    "+1% to all Maximum Elemental Resistances",
    "+(5-10)% to all Elemental Resistances",
    "(10-15)% increased Rarity of Items found",
    "+1 to Level of all Skills",
    "+(10-15) to Strength",
    "+(10-15) to Dexterity",
    "+(10-15) to Intelligence",
    "Life Flasks gain (0.08-0.17) charges per Second",
    "Mana Flasks gain (0.08-0.17) charges per Second",
    "Charms gain (0.08-0.17) charges per Second",
  ],
  "Ring": [
    "+(20-25) to maximum Mana",
    "+(13-19)% to Chaos Resistance",
    "(15-25)% increased Life Regeneration rate",
    "(20-30)% increased Mana Regeneration Rate",
    "+(5-10)% to all Elemental Resistances",
    "(10-15)% increased Rarity of Items found",
    "(20-30)% increased Damage",
    "(4-6)% increased Skill Speed",
    "(15-20)% increased Critical Damage Bonus",
    "+(10-15) to Strength",
    "+(10-15) to Dexterity",
    "+(10-15) to Intelligence",
  ],
  "Belt": [
    "+(30-40) to maximum Life",
    "(15-25)% increased Armour",
    "(15-25)% increased Evasion Rating",
    "(15-25)% increased maximum Energy Shield",
    "+(20-25)% to Fire Resistance",
    "+(20-25)% to Cold Resistance",
    "+(20-25)% to Lightning Resistance",
    "+(1-3)% to Maximum Fire Resistance",
    "+1 to Maximum Endurance Charges",
    "+(10-15) to Strength",
    "+(10-15) to Dexterity",
    "+(10-15) to Intelligence",
  ],
  "Quiver": [
    "+(20-25) to maximum Mana",
    "+(50-100) to Accuracy Rating",
    "(20-30)% increased Damage",
    "(4-6)% increased Skill Speed",
    "(15-20)% increased Critical Damage Bonus",
    "Gain (20-25) Life per enemy killed",
    "Gain (10-15) Mana per enemy killed",
    "+(20-30)% Surpassing chance to Pierce a target",
    "Projectiles have (10-20)% chance to Chain an additional time from terrain",
  ],
  "One-handed": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (9-14) to (15-22) Fire Damage",
    "Adds (8-12) to (13-19) Cold Damage",
    "Adds (1-2) to (29-43) Lightning Damage",
    "Adds (7-11) to (12-18) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "Causes (20-30)% increased Stun Buildup",
    "(10-20)% increased Melee Strike Range with this weapon",
    "Grants 1 Rage on Hit",
    "(20-30)% increased Elemental Damage with Attacks",
  ],
  "Claw": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (9-14) to (15-22) Fire Damage",
    "Adds (8-12) to (13-19) Cold Damage",
    "Adds (1-2) to (29-43) Lightning Damage",
    "Adds (7-11) to (12-18) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "(20-30)% increased Elemental Damage with Attacks",
  ],
  "Two-handed": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (13-20) to (21-31) Fire Damage",
    "Adds (11-17) to (18-26) Cold Damage",
    "Adds (1-3) to (41-61) Lightning Damage",
    "Adds (10-16) to (17-25) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "Causes (20-30)% increased Stun Buildup",
    "(10-20)% increased Melee Strike Range with this weapon",
    "Grants 1 Rage on Hit",
    "(40-50)% increased Elemental Damage with Attacks",
  ],
  "Bow": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (9-14) to (15-22) Fire Damage",
    "Adds (8-12) to (13-19) Cold Damage",
    "Adds (1-2) to (29-43) Lightning Damage",
    "Adds (7-11) to (12-18) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "(10-15)% chance to Maim on Hit",
    "(20-30)% increased Elemental Damage with Attacks",
    "Bow Attacks fire an additional Arrow",
  ],
  "Crossbow": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (13-20) to (21-31) Fire Damage",
    "Adds (11-17) to (18-26) Cold Damage",
    "Adds (1-3) to (41-61) Lightning Damage",
    "Adds (10-16) to (17-25) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "(10-15)% chance to Maim on Hit",
    "(40-50)% increased Elemental Damage with Attacks",
    "Loads an additional bolt",
  ],
  "Talisman": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Physical Damage",
    "Adds (13-20) to (21-31) Fire Damage",
    "Adds (11-17) to (18-26) Cold Damage",
    "Adds (1-3) to (41-61) Lightning Damage",
    "Adds (10-16) to (17-25) Chaos damage",
    "(6-8)% increased Attack Speed",
    "+(5-10)% to Critical Damage Bonus",
    "(40-50)% increased Elemental Damage with Attacks",
  ],
  "Wand": [
    "(10-20)% reduced Attribute Requirements",
    "+1 to Level of all Fire Spell Skills",
    "+1 to Level of all Cold Spell Skills",
    "+1 to Level of all Lightning Spell Skills",
    "+1 to Level of all Chaos Spell Skills",
    "+1 to Level of all Physical Spell Skills",
    "(20-30)% increased Spell Damage",
    "(20-30)% increased Flammability Magnitude",
    "(20-30)% increased Freeze Buildup",
    "(20-30)% increased chance to Shock",
    "(20-30)% increased Critical Hit Chance for Spells",
    "Gain (20-25) Life per enemy killed",
    "Gain (10-15) Mana per enemy killed",
    "(10-15)% increased Cast Speed",
  ],
  "Staff": [
    "(10-20)% reduced Attribute Requirements",
    "+1 to Level of all Fire Spell Skills",
    "+1 to Level of all Cold Spell Skills",
    "+1 to Level of all Lightning Spell Skills",
    "+1 to Level of all Chaos Spell Skills",
    "+1 to Level of all Physical Spell Skills",
    "(40-60)% increased Spell Damage",
    "(20-30)% increased Flammability Magnitude",
    "(20-30)% increased Freeze Buildup",
    "(20-30)% increased chance to Shock",
    "(20-30)% increased Critical Hit Chance for Spells",
    "Gain (20-25) Life per enemy killed",
    "Gain (10-15) Mana per enemy killed",
    "(10-15)% increased Cast Speed",
  ],
  "Sceptre": [
    "(10-20)% reduced Attribute Requirements",
    "(15-25)% increased Spirit",
    "Allies in your Presence deal (20-30)% increased Damage",
    "Allies in your Presence have (5-10)% increased Attack Speed",
    "Allies in your Presence have (5-10)% increased Cast Speed",
    "Allies in your Presence have (10-15)% increased Critical Damage Bonus",
  ],
};

const C = ItemCategory;
const KIND: Partial<Record<ItemCategory, string>> = {
  [C.BodyArmour]: "Body Armour",
  [C.Helmet]: "Helmet",
  [C.Gloves]: "Gloves",
  [C.Boots]: "Boots",
  [C.Buckler]: "Shield",
  [C.TowerShield]: "Shield",
  [C.Targe]: "Shield",
  [C.CrestShield]: "Shield",
  [C.Focus]: "Focus",
  [C.Amulet]: "Amulet",
  [C.Ring]: "Ring",
  [C.Belt]: "Belt",
  [C.Quiver]: "Quiver",
  [C.Dagger]: "One-handed",
  [C.Spear]: "One-handed",
  [C.Flail]: "One-handed",
  [C.OneHandedAxe]: "One-handed",
  [C.OneHandedMace]: "One-handed",
  [C.OneHandedSword]: "One-handed",
  [C.Claw]: "Claw",
  [C.Warstaff]: "Two-handed",
  [C.TwoHandedAxe]: "Two-handed",
  [C.TwoHandedMace]: "Two-handed",
  [C.TwoHandedSword]: "Two-handed",
  [C.Bow]: "Bow",
  [C.Crossbow]: "Crossbow",
  [C.Talisman]: "Talisman",
  [C.Wand]: "Wand",
  [C.Staff]: "Staff",
  [C.Sceptre]: "Sceptre",
};
const ARMOUR = new Set([
  "Body Armour",
  "Helmet",
  "Gloves",
  "Boots",
  "Shield",
  "Focus",
]);
const NO_SOCKET = new Set([
  "Amulet",
  "Ring",
  "Belt",
  "Quiver",
  "Sceptre",
  "Wand",
  "Staff",
]);

/** every enchantment it can get, with the range it rolls in */
export function vaalMods(category: ItemCategory | undefined, text: string) {
  const kind = category && KIND[category];
  if (!kind) return [];
  const has = (re: RegExp) => re.test(text);
  const own = ARMOUR.has(kind)
    ? [
        has(/^Armour: /m) && "Armour",
        has(/^Evasion Rating: /m) && "Evasion",
        has(/^Energy Shield: /m) && "Energy Shield",
      ].filter(Boolean)
    : [];
  const defence = own.length
    ? [
        `(15-25)% increased ${own[0] === "Evasion" && own.length === 1 ? "Evasion Rating" : own.join(" and ")}`,
      ]
    : [];
  return [...defence, ...MODS[kind]];
}

/** what can happen beside an enchantment, in the words of the page */
export function vaalCan(category: ItemCategory, unique: boolean): string[] {
  const kind = KIND[category]!;
  return [
    "Nothing, only that ordinary orbs don't work on it any more.",
    unique
      ? "The numbers of its mods move, to between 0.78 and 1.22 times what they are."
      : "One to three of its mods turn into others at random. That mostly spoils a good piece.",
    ...(kind === "Wand" || kind === "Staff"
      ? ["Its quality changes, to 23% at most."]
      : NO_SOCKET.has(kind)
        ? []
        : ["It gets one more rune socket, past the usual limit."]),
  ];
}

export interface VaalRow {
  text: string;
  /** null: no number shows what it does; undefined: still being tried */
  gain: Gain | null | undefined;
}
/** Each enchantment on the piece you wear, the best first */
export function rankVaal(
  cfg: GloamConfig,
  w: WornItem,
  text: string,
): VaalRow[] {
  const code = Boolean(cfg.character?.code);
  const guess = code ? null : guessOn(cfg, w, text);
  const tried = (t: string): Gain | null | undefined => {
    const piece = [{ slot: w.slot, text: t }];
    const damage = triedOn(cfg, piece);
    const survival = triedOn(cfg, piece, "guard");
    if (damage === undefined || survival === undefined) return undefined;
    return { damage, survival, whole: true };
  };
  const now = guess ? null : tried(text);
  const rows = vaalMods(w.category as ItemCategory, text).map(
    (mod): VaalRow => {
      const line = settleRolls(mod);
      if (guess)
        return {
          text: mod,
          gain: guess(
            `${text.trimEnd()}\n--------\n{ Suffix Modifier "Vaal" }\n${line}`,
          ),
        };
      const then = tried(`${text.trimEnd()}\n--------\n${line} (enchant)`);
      if (then === undefined || now === undefined)
        return { text: mod, gain: undefined };
      if (!then || !now) return { text: mod, gain: null };
      // next to the piece as it is
      const step = (a: number | null, b: number | null) =>
        a == null || b == null ? null : (1 + a) / (1 + b) - 1;
      return {
        text: mod,
        gain: {
          damage: step(then.damage, now.damage),
          survival: step(then.survival, now.survival),
          whole: true,
        },
      };
    },
  );
  const by = (r: VaalRow) => (r.gain ? both(r.gain) : 0);
  return rows.sort((a, b) => by(b) - by(a));
}
