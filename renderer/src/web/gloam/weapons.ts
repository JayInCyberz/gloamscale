// What to look for on each kind of weapon and offhand. The lists are rules of
// thumb for a budget; which mods a kind can roll comes from the game's data.
import { ItemCategory } from "@/parser/meta";
import type { GloamConfig, WornItem } from "./config";
import { KITS } from "./kit";
import type { PlayStyle } from "./style";
import type { WantedStat } from "./suggest";

/** the parser's name to the crafting table's and the game's item class */
export const WEAPON_KINDS: Record<string, [kind: string, itemClass: string]> = {
  "Dagger": ["Dagger", "Daggers"],
  "Claw": ["Claw", "Claws"],
  "Bow": ["Bow", "Bows"],
  "Crossbow": ["Crossbow", "Crossbows"],
  "Spear": ["Spear", "Spears"],
  "Flail": ["Flail", "Flails"],
  "Talisman": ["Talisman", "Talismans"],
  "Warstaff": ["Quarterstaff", "Quarterstaves"],
  "One Hand Sword": ["One Hand Sword", "One Hand Swords"],
  "Two Hand Sword": ["Two Hand Sword", "Two Hand Swords"],
  "One Hand Mace": ["One Hand Mace", "One Hand Maces"],
  "Two Hand Mace": ["Two Hand Mace", "Two Hand Maces"],
  "One Hand Axe": ["One Hand Axe", "One Hand Axes"],
  "Two Hand Axe": ["Two Hand Axe", "Two Hand Axes"],
  "Wand": ["Wand", "Wands"],
  "Staff": ["Staff", "Staves"],
  "Sceptre": ["Sceptre", "Sceptres"],
  "Quiver": ["Quiver", "Quivers"],
  "Focus": ["Focus", "Foci"],
  "Buckler": ["Buckler", "Bucklers"],
  "Targe": ["Targe", "Targes"],
  "Shield": ["Tower Shield", "Tower Shields"],
  "CrestShield": ["Crest Shield", "Crest Shields"],
};
/** "Quarterstaff" for the parser's "Warstaff" */
export const sayKindOf = (category: string) =>
  ({
    TrapTool: "Trap",
    TowerShield: "Tower Shield",
  })[category] ??
  WEAPON_KINDS[category]?.[0] ??
  category;

type Role = "hit" | "cast" | "lead" | "quiver" | "guard";
export function roleOf(category: string): Role {
  if (/^(Wand|Staff)$/.test(category)) return "cast";
  if (category === "Sceptre") return "lead";
  if (category === "Quiver") return "quiver";
  if (/^(Focus|Buckler|Shield|Targe|CrestShield)$/.test(category))
    return "guard";
  return "hit";
}
const TWO_HANDS =
  /^(Bow|Crossbow|Staff|Warstaff|Two Hand .*|Talisman|TrapTool)$/;

/**
 * The kind of weapon that belongs in a hand: what is there, or what the other
 * hand and your main skill ask for. null = leave that hand alone.
 */
export function kindFor(
  slot: string,
  worn: Map<string, WornItem>,
  s: PlayStyle,
): ItemCategory | null {
  const has = worn.get(slot)?.category;
  if (has) return has as ItemCategory;
  const set = slot.replace(/ (main|off) hand$/, "");
  const main = worn.get(`${set} main hand`)?.category;
  if (/off hand$/.test(slot)) {
    if (main === "Bow") return ItemCategory.Quiver;
    if (main === "Dagger") return ItemCategory.Dagger;
    if (main === "Wand") return ItemCategory.Focus;
    // a second weapon, a shield or nothing: that one is yours to choose
    return null;
  }
  if (worn.get(slot)) return null;
  const asks = s.weapons.length <= 3 ? s.weapons[0] : undefined;
  return (asks ?? KITS[s.className].weapons[0]) as ItemCategory;
}
export const twoHanded = (category: string) => TWO_HANDS.test(category);

const want = (key: string, label: string, min: number): WantedStat => ({
  key,
  label,
  min,
});
/** at least two of these make a piece worth a look */
export function wishFor(category: string, s: PlayStyle): WantedStat[] {
  const levels =
    s.melee || s.eclipse
      ? want("meleeLevel", "+Melee levels", 1)
      : want("projLevel", "+Projectile levels", 1);
  switch (roleOf(category)) {
    case "cast":
      return [
        want("spellMore", "Spell damage", category === "Staff" ? 45 : 25),
        want("castSpeed", "Cast speed", 10),
        want("spellLevel", "+Spell levels", 1),
        want("spellCrit", "Spell crit chance", 25),
        want("spellCritDamage", "Spell crit damage", 14),
      ];
    case "lead":
      return [
        want("minionLevel", "+Minion levels", 1),
        want("spiritPct", "Spirit", 25),
        want("alliesDamage", "Allies' damage", 35),
        want("minionLife", "Minion life", 20),
      ];
    case "quiver":
      return [
        want("attackSpeed", "Attack speed", 7),
        want("projLevel", "+Projectile levels", 1),
        want("attackCrit", "Attack crit chance", 15),
        want("attackCritDamage", "Attack crit damage", 14),
        want("bowDamage", "Damage with bows", 18),
      ];
    default:
      return [
        want("physPct", "% physical", 70),
        want("critChance", "Crit chance", 25),
        want("attackSpeed", "Attack speed", 8),
        levels,
        want("critDamage", "Crit damage", 14),
      ];
  }
}

/** The weapons you fight with, the one of your main skill first */
export function weaponsNow(cfg: GloamConfig, s: PlayStyle): string[] {
  const held = cfg.worn.flatMap((w) =>
    w.slot.startsWith("Set ") && w.category ? [w.category] : [],
  );
  const all = held.length ? held : KITS[s.className].weapons.slice(0, 1);
  return [...new Set(all)].filter((c) => roleOf(c) !== "guard");
}
