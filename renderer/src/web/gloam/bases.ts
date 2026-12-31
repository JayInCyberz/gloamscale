// White items sell as they are: to try an Orb of Chance on, or to craft on.
// What the buyer pays for is the base, its item level, and extra quality or
// sockets, so that is all they are compared on.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { ARMOUR, WEAPON } from "@/parser/meta";
import { maxUsefulItemLevel } from "@/web/price-check/filters/common";

/**
 * The unique people hope for with an Orb of Chance. These are the two NeverSink's
 * loot filter ranks as chancing bases (30 Dec 2026); look again each patch.
 */
const CHANCE: Record<string, string> = {
  "Heavy Belt": "Headhunter",
  "Utility Belt": "Mageblood",
};
export const chanceBases = () => Object.keys(CHANCE);
const JEWELRY = new Set([
  ItemCategory.Ring,
  ItemCategory.Amulet,
  ItemCategory.Belt,
  ItemCategory.Quiver,
]);
/** Rule of thumb: below this, crafters look for a better one */
const CRAFTABLE = 75;
/** from here on more item level means better mods, and a better price */
const HIGH = 80;

export interface WhiteBase {
  /** the unique it is bought for */
  chance: string | null;
  quality: number;
  sockets: number;
  /** what a crafter asks for at least; 0 when it doesn't matter */
  level: number;
  /** whether a price check looks it up by itself */
  wanted: boolean;
}
export function whiteBase(item: ParsedItem): WhiteBase | null {
  const { category, augmentSockets: s } = item;
  if (
    item.rarity !== ItemRarity.Normal ||
    category == null ||
    item.isUnidentified ||
    !(ARMOUR.has(category) || WEAPON.has(category) || JEWELRY.has(category))
  ) {
    return null;
  }
  const chance = item.isCorrupted ? null : (CHANCE[item.info.refName] ?? null);
  const quality = (item.quality ?? 0) > 20 ? item.quality! : 0;
  const sockets = s && s.current > s.normal ? s.current : 0;
  const level = Math.min(item.itemLevel ?? 0, maxUsefulItemLevel(category));
  return {
    chance,
    quality,
    sockets,
    level: chance && level < HIGH ? 0 : level,
    wanted: Boolean(chance || quality || sockets || level >= CRAFTABLE),
  };
}

/** What to ask for, one search each. The second only when the first finds few. */
export function whiteAsks(b: WhiteBase) {
  const { quality, sockets, level } = b;
  // sockets take the room the item level would need
  const first = { quality: sockets ? 0 : quality, sockets, level };
  if (sockets) first.level = 0;
  return first.level ? [first, { ...first, level: 0 }] : [first];
}

export const whiteBasis = (item: ParsedItem, b: WhiteBase): string[] => [
  `white ${item.info.refName}`,
  b.level && !b.sockets ? `item level ${b.level}` : "any item level",
  ...(b.sockets ? [`${b.sockets} socket${b.sockets === 1 ? "" : "s"}`] : []),
  ...(b.quality ? [`${b.quality}% quality`] : []),
];

/** Why anyone buys it, long for the sheet and short for the tag */
export function whitePitch(
  item: ParsedItem,
): { why: string; brief: string } | null {
  const b = whiteBase(item);
  if (!b?.wanted) return null;
  if (b.chance) {
    return {
      why: `Buyers use Orbs of Chance on it, hoping for ${b.chance}. That only works on a white one that isn't corrupted, so sell it untouched.`,
      brief: `White, for ${b.chance} tries`,
    };
  }
  if (b.sockets || b.quality) {
    const has = b.sockets ? "an extra socket" : `${b.quality}% quality`;
    return {
      why: `Crafters pay for ${has}, which is hard to add. Sell it white and untouched.`,
      brief: `White, with ${has}`,
    };
  }
  return {
    why: `A white base to craft on. Its item level ${item.itemLevel} decides which mods it can get.`,
    brief: `White base, level ${item.itemLevel}`,
  };
}
