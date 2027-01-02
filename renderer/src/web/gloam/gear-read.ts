import { ItemCategory, type ParsedItem } from "@/parser";
import { evaluateFit, nameOf, wornAs, wornFrom } from "./build";
import {
  type BeltItem,
  ELEMENTS,
  type GloamConfig,
  RES_CAP,
  type ScoredMod,
  type SkillInfo,
  type WornItem,
  type WornJewel,
} from "./config";
import { COIN_SLOTS } from "./coin-slots";
import { linesOf } from "./line-gains";
import { factsOf } from "./style";
import { meOf } from "./full-damage";
import { type Gain, gainOf, resIn } from "./gains";

/** Reading your gear in from the game: every worn piece you check goes to its
 * slot by itself, until you are done. */
export interface GearRead {
  char: string;
  /** when it started or last took a piece in */
  at: number;
  /** when it started */
  from?: number;
  /** the slots read in so far */
  took: string[];
  /** what was worn before, to put it back */
  before: WornItem[];
  /** how many jewels were read in, and those from before */
  jewels?: number;
  jewelsBefore?: WornJewel[];
  /** a flask or charm was read in */
  belt?: true;
  /** how many Prospero's Coins were read in */
  coins?: number;
}

export type SeenKind = "pieces" | "jewels" | "belt" | "gems" | "coins";
/** What the last round took in, for the check-up: it stays after Done */
export interface GearSeen {
  at: number;
  /** when that round started */
  round: number;
  took: Partial<Record<SeenKind, number>>;
  /** the last one it refused, and why */
  refused?: string;
}
export function seen(
  had: GearSeen | undefined,
  kind: SeenKind,
  name: string,
  { ok, say }: { ok: boolean; say: string },
  { from, took: slots, jewels, coins }: GearRead,
  now = Date.now(),
): GearSeen {
  const round = from ?? 0;
  const took = had?.round === round ? had.took : {};
  // the same piece twice is one piece
  const known = { pieces: slots.length, jewels, coins, belt: 0, gems: 0 }[kind];
  return ok
    ? {
        at: now,
        round,
        took: { ...took, [kind]: known || (took[kind] ?? 0) + 1 },
      }
    : { at: now, round, took, refused: `${name}: ${say}` };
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
  jewels: WornJewel[] = [],
): GearRead => ({
  char,
  at: now,
  from: now,
  took: [],
  before: worn,
  jewels: 0,
  jewelsBefore: jewels,
});

/** the most charms a belt holds */
const MOST_CHARMS = 3;
/** A flask or charm: one flask of a kind, and the first read in clears the old ones */
export function takeBelt(
  item: ParsedItem,
  belt: BeltItem[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; belt?: BeltItem[]; read?: GearRead } {
  const base = item.info.unique?.base ?? item.info.refName;
  const had = read.belt ? belt : [];
  const flask = /(Life|Mana) Flask$/.exec(base)?.[0];
  const same = (b: BeltItem) =>
    flask ? b.base.endsWith(flask) : b.base === base;
  const rest = had.filter((b) => !same(b));
  if (!flask && rest.filter((b) => /Charm$/.test(b.base)).length >= MOST_CHARMS)
    return { ok: false, say: `${MOST_CHARMS} charms are read in already` };
  const one = {
    base,
    ...(item.info.unique && { unique: item.info.refName }),
  };
  return {
    ok: true,
    say: `Read in: ${base}`,
    belt: [...rest, one],
    read: { ...read, at: now, belt: true },
  };
}

/** A skill gem of yours; its supports are not written on it */
export function takeSkill(
  item: ParsedItem,
  skills: SkillInfo[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; skills?: SkillInfo[]; read?: GearRead } {
  const name = item.info.refName;
  if (!factsOf(name))
    return { ok: false, say: "Only skill gems, no supports or uncut gems" };
  const level = item.gemLevel ?? 0;
  const had = skills.find((s) => s.name === name);
  if (had?.level === level) return { ok: true, say: `Read already: ${name}` };
  const skill = { name, level, quality: item.quality ?? 0, supports: [] };
  return {
    ok: true,
    say: `Read in: ${name}${level ? `, level ${level}` : ""}`,
    skills: had
      ? skills.map((s) => (s === had ? { ...s, ...skill } : s))
      : [...skills, { ...skill, sets: [] }],
    read: { ...read, at: now },
  };
}

/** nobody has more sockets than this, so it is a jewel from the ground */
const MOST_JEWELS = 20;
/** The first one read in clears those from before, the others join it */
export function takeJewel(
  item: ParsedItem,
  jewels: WornJewel[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; jewels?: WornJewel[]; read?: GearRead } {
  if (item.isUnidentified) return { ok: false, say: "Identify it first" };
  const had = read.jewels ? jewels : [];
  const lines = linesOf(item.rawText);
  const name = nameOf(item);
  const same = (j: WornJewel) =>
    j.name === name && j.lines.join() === lines.join();
  if (had.some(same)) return { ok: true, say: "Read already: this jewel" };
  if (had.length >= MOST_JEWELS)
    return { ok: false, say: `${MOST_JEWELS} jewels are read in already` };
  const jewel: WornJewel = {
    node: 0,
    name,
    base: item.info.refName,
    rarity: item.rarity ?? "",
    lines,
  };
  return {
    ok: true,
    say: `Read in: jewel ${had.length + 1}`,
    jewels: [...had, jewel],
    read: { ...read, at: now, jewels: had.length + 1 },
  };
}

/** A Prospero's Coin, of which an Assassin wears two */
export function takeCoin(
  item: ParsedItem,
  coins: string[][],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; coins?: string[][]; read?: GearRead } {
  if (item.isUnidentified) return { ok: false, say: "Identify it first" };
  const had = read.coins ? coins : [];
  const lines = linesOf(item.rawText);
  if (had.some((c) => c.join() === lines.join()))
    return { ok: true, say: "Read already: this coin" };
  if (had.length >= COIN_SLOTS)
    return { ok: false, say: `${COIN_SLOTS} coins are read in already` };
  return {
    ok: true,
    say: `Read in: coin ${had.length + 1}`,
    coins: [...had, lines],
    read: { ...read, at: now, coins: had.length + 1 },
  };
}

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

const modsOf = (mods: ScoredMod[]) =>
  mods
    .map((m) => `${m.key ?? m.els.join()} ${Math.round(m.value)}`)
    .sort()
    .join();
/**
 * A piece you wear that you crafted on since it was read in: the new one in its
 * slot, and what that brings. null when it is as it was, or not yours.
 */
export function keptUp(
  item: ParsedItem,
  cfg: GloamConfig,
): {
  slot: string;
  worn: WornItem[];
  gain: Gain;
  /** your panel was read with the old one on */
  res: GloamConfig["res"];
} | null {
  const was = wornAs(item, cfg.worn);
  if (!was) return null;
  const now = wornFrom(item, was.slot);
  const filled = (w: WornItem) => w.sockets && w.sockets.empty;
  const same =
    modsOf(was.mods) === modsOf(now.mods) &&
    (was.sockets == null ||
      now.sockets == null ||
      (filled(was) === filled(now) &&
        JSON.stringify(was.runes ?? {}) === JSON.stringify(now.runes ?? {})));
  if (same) return null;
  const { damage } = evaluateFit(item, cfg, was.slot);
  // a plain estimate: it must be there at once
  const me = { ...meOf(cfg), full: undefined, guard: undefined };
  const res = { ...cfg.res };
  for (const el of ELEMENTS) {
    if (res[el] == null) continue;
    const from = (w: WornItem) => resIn(w.mods, el) + (w.runes?.[el] ?? 0);
    const to = res[el]! + from(now) - from(was);
    res[el] = Math.min(to, Math.max(RES_CAP, res[el]!));
  }
  return {
    slot: was.slot,
    res,
    worn: cfg.worn.map((w) => (w === was ? now : w)),
    gain: gainOf(me, was.slot, now.mods, damage, item.rawText),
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
