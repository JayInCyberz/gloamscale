// The mods worth asking about: one good roll of each, for the way you play. What
// each would add is worked out for your whole build, so the list is about you.
import type { PlayStyle } from "./style";

export interface Try {
  line: string;
  /** where such a mod is found */
  on: string;
}
const t = (line: string, on: string): Try => ({ line, on });

/** What the damage engine calls damage that goes back to whoever hits you */
export const THORNS = "Thorns";

/** `lead` is the skill the damage engine found the most damage in */
export function linesFor(s: PlayStyle, lead?: string): Try[] {
  if (lead === THORNS) {
    return [
      t("101 to 152 Physical Thorns damage", "belt, body armour, shield"),
      t("18% increased Thorns damage", "jewels"),
      t("35% increased Critical Hit Chance", "amulet, jewels"),
      t("35% increased Critical Damage Bonus", "amulet, gloves, jewels"),
    ];
  }
  if (s.way === "minion") {
    return [
      t("+2 to Level of all Minion Skills", "amulet, sceptre, helmet"),
      t("Minions deal 30% increased Damage", "sceptre, jewels"),
      t("Minions have 10% increased Attack and Cast Speed", "sceptre, jewels"),
      t("Minions have 30% increased Critical Hit Chance", "jewels"),
      t("Minions have 20% increased Critical Damage Bonus", "jewels"),
      t("Allies in your Presence deal 50% increased Damage", "sceptre"),
    ];
  }
  const kinds = s.hits.length ? s.hits : (["Physical"] as const);
  if (s.way === "spell") {
    return [
      t("+2 to Level of all Spell Skills", "amulet, wand, staff"),
      t("60% increased Spell Damage", "wand, focus, staff"),
      ...kinds.map((k) => t(`40% increased ${k} Damage`, "wand, jewels, ring")),
      t("20% increased Cast Speed", "wand, ring, amulet"),
      t("60% increased Critical Hit Chance for Spells", "wand, focus"),
      t("35% increased Critical Damage Bonus", "amulet, ring, jewels"),
      t("Gain 20% of Damage as Extra Cold Damage", "wand, staff"),
    ];
  }
  return [
    s.melee
      ? t("+2 to Level of all Melee Skills", "gloves, amulet, weapon")
      : t("+2 to Level of all Projectile Skills", "quiver, amulet, weapon"),
    t("Adds 8 to 14 Physical Damage to Attacks", "rings, gloves"),
    t("Adds 12 to 20 Cold Damage to Attacks", "rings, gloves"),
    t("Adds 1 to 40 Lightning Damage to Attacks", "rings, gloves"),
    t("Adds 14 to 22 Fire Damage to Attacks", "rings, gloves"),
    t("12% increased Attack Speed", "gloves, jewels"),
    t("35% increased Critical Hit Chance", "amulet, jewels"),
    t("35% increased Critical Damage Bonus", "amulet, gloves, jewels"),
    t("25% increased Elemental Damage with Attacks", "jewels, quiver"),
    ...(s.eclipse
      ? [
          t("20% increased Damage with Ambushing Skills", "jewels"),
          t("+8 to Maximum Darkness", "daggers"),
        ]
      : []),
    t("+150 to Accuracy Rating", "gloves, helmet, rings"),
  ];
}
