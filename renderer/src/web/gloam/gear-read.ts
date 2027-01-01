import { ItemCategory, type ParsedItem } from "@/parser";
import { wornFrom } from "./build";
import type { WornItem } from "./config";

/** Reading your gear in from the game: every worn piece you check goes to its
 * slot by itself, until you are done. */
export interface GearRead {
  char: string;
  /** when it started or last took a piece in */
  at: number;
  /** the slots read in so far */
  took: string[];
  /** what was worn before, to put it back */
  before: WornItem[];
}

/** nobody thinks of it any more: a find from the ground is no gear */
export const GEAR_MS = 10 * 60_000;
export const gearOn = (
  read: GearRead | undefined,
  char: string,
  now = Date.now(),
) => Boolean(read && read.char === char && now - read.at < GEAR_MS);

const C = ItemCategory;
const MAIN = ["Set I main hand", "Set II main hand"];
const OFF = ["Set I off hand", "Set II off hand"];
const HANDS = [MAIN[0], OFF[0], MAIN[1], OFF[1]];
const WORN: Partial<Record<ItemCategory, string[]>> = {
  [C.Helmet]: ["Helmet"],
  [C.BodyArmour]: ["Body armour"],
  [C.Gloves]: ["Gloves"],
  [C.Boots]: ["Boots"],
  [C.Amulet]: ["Amulet"],
  [C.Ring]: ["Left ring", "Right ring"],
  [C.Belt]: ["Belt"],
};
/** what everybody wears; the other hands can be empty on purpose */
const WANTED = [MAIN[0], ...Object.values(WORN).flat()];
/** can go in either hand */
const EITHER = new Set([
  C.Dagger,
  C.Claw,
  C.OneHandedAxe,
  C.OneHandedMace,
  C.OneHandedSword,
  C.Sceptre,
]);
const MAIN_ONLY = new Set([
  C.Wand,
  C.Spear,
  C.Flail,
  C.Bow,
  C.Crossbow,
  C.Staff,
  C.Warstaff,
  C.Talisman,
  C.TwoHandedAxe,
  C.TwoHandedMace,
  C.TwoHandedSword,
]);
const OFF_ONLY = new Set([
  C.Quiver,
  C.Focus,
  C.Buckler,
  C.TowerShield,
  C.Targe,
  C.CrestShield,
]);

/** where a piece can be worn, whatever your class mostly uses */
export function wearable(kind?: string): string[] {
  const category = kind as ItemCategory | undefined;
  if (!category) return [];
  if (EITHER.has(category)) return HANDS;
  if (MAIN_ONLY.has(category)) return MAIN;
  if (OFF_ONLY.has(category)) return OFF;
  return WORN[category] ?? [];
}

export const startGear = (
  char: string,
  worn: WornItem[],
  now = Date.now(),
): GearRead => ({ char, at: now, took: [], before: worn });

/** the slots everybody fills that are still to come */
export const stillToRead = (read: GearRead) =>
  WANTED.filter((s) => !read.took.includes(s));

export interface Taken {
  /** null: nothing was taken in */
  slot: string | null;
  say: string;
  worn?: WornItem[];
  read?: GearRead;
}

export function takeIn(
  item: ParsedItem,
  worn: WornItem[],
  read: GearRead,
  now = Date.now(),
): Taken {
  const slots = wearable(item.category);
  if (!slots.length) return { slot: null, say: "Not a piece of gear" };
  if (item.isUnidentified) return { slot: null, say: "Identify it first" };
  const again = worn.find(
    (w) => read.took.includes(w.slot) && w.text === item.rawText,
  );
  if (again) return { slot: again.slot, say: `Read already: ${again.slot}` };
  const slot = slots.find((s) => !read.took.includes(s));
  if (!slot)
    return {
      slot: null,
      say: `${slots.length > 1 ? "These slots are" : `${slots[0]} is`} read in already`,
    };
  return {
    slot,
    say: `Read in: ${slot}`,
    worn: [...worn.filter((w) => w.slot !== slot), wornFrom(item, slot)],
    read: { ...read, at: now, took: [...read.took, slot] },
  };
}

/** You had it in another hand: puts it there, and what was there in its place */
export function moveTo(
  worn: WornItem[],
  read: GearRead,
  from: string,
  to: string,
): { worn: WornItem[]; read: GearRead } {
  const swapped = worn.find((w) => w.slot === to);
  // a piece from before this reading gives way, one read in now trades places
  const trades = swapped && read.took.includes(to);
  return {
    worn: worn
      .filter((w) => w.slot !== to || trades)
      .map((w) =>
        w.slot === from
          ? { ...w, slot: to }
          : w.slot === to
            ? { ...w, slot: from }
            : w,
      ),
    read: {
      ...read,
      took: trades ? read.took : read.took.map((s) => (s === from ? to : s)),
    },
  };
}
