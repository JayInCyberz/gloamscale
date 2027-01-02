import { ItemCategory, ItemRarity, type ParsedItem } from "@/parser";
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
import type { Place } from "@ipc/doll";
import { beltOf } from "./charms";
import { COIN_SLOTS } from "./coin-slots";
import { isCoin } from "./prospero";
import { linesOf } from "./line-gains";
import { MOST_SUPPORTS, putSupport, SUPPORT_NAMES } from "./my-supports";
import { factsOf } from "./style";
import { meOf } from "./full-damage";
import { type Gain, gainOf, resIn } from "./gains";

/** Reading your gear in from the game: the panel's key on a piece you wear puts
 * it in its slot. Presses that follow each other are one round, to undo it whole. */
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
  /** the last time a piece made way for another one: your panel has changed too */
  changed?: number;
  /** how many jewels were read in, and those from before */
  jewels?: number;
  jewelsBefore?: WornJewel[];
  /** a flask or charm was read in */
  belt?: true;
  /** how many Prospero's Coins were read in */
  coins?: number;
  /** the skill gem read last: a support read next sits on it */
  skill?: string;
  /** it is in the character that was made of your gear */
  inMade?: boolean;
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

/** after this long without a press, the next one starts a new round */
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
const isCharm = (b: BeltItem) => b.base.endsWith(" Charm");
/** A flask or charm: one of a kind. A fourth charm takes the place of the one
 * that was read in first */
export function takeBelt(
  item: ParsedItem,
  belt: BeltItem[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; belt?: BeltItem[]; read?: GearRead } {
  const base = item.info.unique?.base ?? item.info.refName;
  const flask = /(Life|Mana) Flask$/.exec(base)?.[0];
  const rest = belt.filter((b) =>
    flask ? !b.base.endsWith(flask) : b.base !== base,
  );
  const charms = rest.filter(isCharm);
  const gone = !flask && charms.length >= MOST_CHARMS ? charms[0] : undefined;
  const one = {
    base,
    ...(item.info.unique && { unique: item.info.refName }),
  };
  return {
    ok: true,
    say: `Read in: ${base}`,
    belt: [...rest.filter((b) => b !== gone), one],
    read: { ...read, at: now, belt: true },
  };
}

/** A skill gem of yours. Its supports are not written on it: read next, each goes
 * on the skill before it. */
export function takeSkill(
  item: ParsedItem,
  skills: SkillInfo[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; skills?: SkillInfo[]; read?: GearRead } {
  const name = item.info.refName;
  if (SUPPORT_NAMES.includes(name)) {
    const on = skills.find((s) => s.name === read.skill);
    if (!on)
      return { ok: false, say: "Read in the skill it is on first, then this" };
    if (on.supports.includes(name))
      return { ok: true, say: `Read already: ${name} on ${on.name}` };
    const next = putSupport(skills, on.name, name);
    return next
      ? {
          ok: true,
          say: `Read in: ${name} on ${on.name}`,
          skills: next,
          read: { ...read, at: now },
        }
      : {
          ok: false,
          say: `${on.name} has ${MOST_SUPPORTS} supports already`,
        };
  }
  if (!factsOf(name))
    return { ok: false, say: "Only skill and support gems, no uncut ones" };
  const level = item.gemLevel ?? 0;
  const had = skills.find((s) => s.name === name);
  if (had?.level === level)
    return {
      ok: true,
      say: `Read already: ${name}`,
      read: { ...read, skill: name },
    };
  const skill = {
    name,
    level,
    quality: item.quality ?? 0,
    supports: had?.supports ?? [],
  };
  return {
    ok: true,
    say: `Read in: ${name}${level ? `, level ${level}` : ""}`,
    skills: had
      ? skills.map((s) => (s === had ? { ...s, ...skill } : s))
      : [...skills, { ...skill, sets: [] }],
    read: { ...read, at: now, skill: name },
  };
}

/** nobody has more sockets than this, so it is a jewel from the ground */
const MOST_JEWELS = 20;
/** Each one joins those you have; "Leave out" on the page takes one off */
export function takeJewel(
  item: ParsedItem,
  jewels: WornJewel[],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; jewels?: WornJewel[]; read?: GearRead } {
  if (item.isUnidentified) return { ok: false, say: "Identify it first" };
  const had = jewels;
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
    read: { ...read, at: now, jewels: (read.jewels ?? 0) + 1 },
  };
}

/** A Prospero's Coin, of which an Assassin wears two: a third one takes the
 * place of the older */
export function takeCoin(
  item: ParsedItem,
  coins: string[][],
  read: GearRead,
  now = Date.now(),
): { say: string; ok: boolean; coins?: string[][]; read?: GearRead } {
  if (item.isUnidentified) return { ok: false, say: "Identify it first" };
  const lines = linesOf(item.rawText);
  if (coins.some((c) => c.join() === lines.join()))
    return { ok: true, say: "Read already: this coin" };
  const next = [...coins, lines].slice(-COIN_SLOTS);
  return {
    ok: true,
    say: `Read in: coin ${next.length}`,
    coins: next,
    read: { ...read, at: now, coins: (read.coins ?? 0) + 1 },
  };
}

/** the slots everybody fills of which the app knows no piece */
export const stillToRead = (worn: WornItem[]) =>
  WANTED.filter((s) => !worn.some((w) => w.slot === s));

/** "Boots, belt and 3 more" */
export function inText(slots: string[], most = slots.length) {
  const names = slots.map((s, i) =>
    i ? s.toLowerCase().replace("set i ", "set I ") : s,
  );
  const more = names.length - most;
  return more > 1
    ? `${names.slice(0, most).join(", ")} and ${more} more`
    : names.join(", ");
}

/** The slot a piece is in, by where the cursor was; a guess where that says nothing */
function slotFor(
  item: ParsedItem,
  worn: WornItem[],
  read: GearRead,
  place: Place,
): string | null {
  const slots = wearable(item.category);
  if (slots.length < 2) return slots[0] ?? null;
  if (place.ring && slots.includes(place.ring)) return place.ring;
  const hand = (place.hand === "off" ? OFF : MAIN).filter((s) =>
    slots.includes(s),
  );
  const near = place.hand && hand.length ? hand : slots;
  if (place.hand && place.set && hand.length === 2) return hand[place.set - 1];
  const mine = wornAs(item, worn)?.slot;
  if (mine && near.includes(mine)) return mine;
  const open = near.filter((s) => !read.took.includes(s));
  const empty = (s: string) => !worn.some((w) => w.slot === s);
  // both hands of set I before set II, which many leave empty on purpose
  const first = open.filter((s) => !s.startsWith("Set II "));
  return (
    first.find(empty) ?? first[0] ?? open.find(empty) ?? open[0] ?? near[0]
  );
}

export interface Taken {
  /** null: nothing was taken in */
  slot: string | null;
  say: string;
  /** the piece that made way */
  was?: string;
  worn?: WornItem[];
  read?: GearRead;
}

export function takeIn(
  item: ParsedItem,
  worn: WornItem[],
  read: GearRead,
  now = Date.now(),
  place: Place = { where: "worn" },
): Taken {
  const slot = slotFor(item, worn, read, place);
  if (!slot) return { slot: null, say: "Not a piece of gear" };
  if (item.isUnidentified) return { slot: null, say: "Identify it first" };
  const next = wornFrom(item, slot);
  const old = worn.find((w) => w.slot === slot);
  const same = old && wornAs(item, [old]);
  // it was in another slot before. A rare one is one of a kind; of the others
  // you can wear two, so what this round put there stays
  const twin = worn.find(
    (w) =>
      w.slot !== slot &&
      wornAs(item, [w]) &&
      (item.rarity === ItemRarity.Rare || !read.took.includes(w.slot)),
  );
  const other = old && !same ? old : undefined;
  return {
    slot,
    say:
      old?.text === item.rawText ? `Read already: ${slot}` : `Read in: ${slot}`,
    ...(other && { was: other.name }),
    worn: [...worn.filter((w) => w !== old && w !== twin), next],
    read: {
      ...read,
      at: now,
      took: [...read.took.filter((s) => s !== slot), slot],
      ...(other && { changed: now }),
    },
  };
}

/** What one press took in, or why not */
export interface TookMine {
  kind: SeenKind;
  ok: boolean;
  say: string;
  was?: string;
  /** what changes in the settings */
  now: Partial<
    Pick<
      GloamConfig,
      "worn" | "res" | "readJewels" | "readBelt" | "readCoins" | "gearRead"
    >
  >;
  skills?: SkillInfo[];
}
const isBelt = (i: ParsedItem) =>
  i.category === C.Flask || i.category === C.Charm;
const isGem = (i: ParsedItem) =>
  i.category === C.Gem || i.category === C.MetaGem;

/**
 * Whether one more press has to say that it is yours: what lies in your bag or
 * stash may be a find. Gems, and jewels outside the bag, can't be told apart.
 */
export const mustAsk = (item: ParsedItem, { where }: Place) =>
  !isGem(item) &&
  where !== "worn" &&
  (where === "bag" || !(item.category === C.Jewel || isCoin(item)));

export function takeMine(
  item: ParsedItem,
  cfg: GloamConfig,
  place: Place,
  now = Date.now(),
): TookMine {
  const had = cfg.gearRead ?? undefined;
  const read = gearOn(had, cfg.charId, now)
    ? { ...had!, inMade: false }
    : startGear(cfg.charId, cfg.worn, now, cfg.readJewels);
  // a build code knows these better, and the pages go by it
  const coded = cfg.character != null && cfg.character.made == null;
  const fromCode = (kind: SeenKind, what: string): TookMine => ({
    kind,
    ok: false,
    say: `Your ${what} come from your build code`,
    now: {},
  });
  if (item.category === C.Jewel) {
    if (coded) return fromCode("jewels", "jewels");
    const t = takeJewel(item, cfg.readJewels ?? [], read, now);
    return {
      ...t,
      kind: "jewels",
      now: t.jewels ? { readJewels: t.jewels, gearRead: t.read } : {},
    };
  }
  if (isCoin(item)) {
    if (coded) return fromCode("coins", "coins");
    const t = takeCoin(item, cfg.readCoins ?? [], read, now);
    return {
      ...t,
      kind: "coins",
      now: t.coins ? { readCoins: t.coins, gearRead: t.read } : {},
    };
  }
  if (isBelt(item)) {
    const t = takeBelt(item, beltOf(cfg), read, now);
    return { ...t, kind: "belt", now: { readBelt: t.belt, gearRead: t.read } };
  }
  if (isGem(item)) {
    if (coded) return fromCode("gems", "skills");
    const t = takeSkill(item, cfg.readSkills ?? [], read, now);
    return {
      kind: "gems",
      ok: t.ok,
      say: t.say,
      skills: t.skills,
      now: t.read
        ? {
            // nothing new: the made character still holds all of it
            gearRead: t.skills ? t.read : { ...t.read, inMade: had?.inMade },
          }
        : {},
    };
  }
  const t = takeIn(item, cfg.worn, read, now, place);
  // crafted on since: the numbers of your panel move with it
  const crafted = t.worn ? keptUp(item, cfg) : null;
  return {
    kind: "pieces",
    ok: t.slot != null,
    say: t.say,
    was: t.was,
    now: t.worn
      ? {
          worn: t.worn,
          gearRead: t.read,
          ...(crafted?.slot === t.slot && { res: crafted.res }),
        }
      : {},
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

/** You wear it in another slot: what was there trades places with it */
export const moveTo = (
  worn: WornItem[],
  from: string,
  to: string,
): WornItem[] =>
  worn.map((w) =>
    w.slot === from
      ? { ...w, slot: to }
      : w.slot === to
        ? { ...w, slot: from }
        : w,
  );
