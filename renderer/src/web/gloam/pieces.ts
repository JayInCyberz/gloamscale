// Bases and uniques for the build planner, from Path of Building's tables
// (tools/make-pieces.mjs). No Vue here.
import { ITEM_BY_REF } from "@/assets/data";
import { baseClass, KITS } from "./kit";
import { settleRolls, toClipboard } from "./pob";
import { WEAPON_KINDS } from "./weapons";

type RawBase = [
  kind: string,
  level: number,
  needs: [number, number, number],
  implicits: string[],
  numbers: number[],
];
type RawUnique = [string, string, number, string[], string[], 1?];
export interface PieceData {
  bases: Record<string, RawBase>;
  uniques: RawUnique[];
}
let DATA: PieceData | null = null;
const byKind = new Map<string, Base[]>();
export const setPieceData = (data: PieceData) => {
  DATA = data;
  byKind.clear();
};
let loading: Promise<void> | null = null;
export function loadPieceData(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/pieces.json`)
    .then((r) => r.json())
    .then(setPieceData)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** kind in the tables to the game's item class */
export const ITEM_CLASSES: Record<string, string> = {
  "Helmet": "Helmets",
  "Body Armour": "Body Armours",
  "Gloves": "Gloves",
  "Boots": "Boots",
  "Amulet": "Amulets",
  "Ring": "Rings",
  "Belt": "Belts",
  ...Object.fromEntries(Object.values(WEAPON_KINDS)),
};

export interface Base {
  name: string;
  kind: string;
  level: number;
  /** strength, dexterity, intelligence */
  needs: [number, number, number];
  implicits: string[];
  numbers: number[];
}
export interface Unique {
  name: string;
  base: string;
  kind: string;
  level: number;
  implicits: string[];
  explicits: string[];
  /** it comes in several kinds, and this is one of them */
  varies: boolean;
}
/** Path of Building's marks aren't words of the game, and an amulet that comes
 * with one of several skills doesn't come with all of them. */
export function plainLines(lines: string[]): string[] {
  const said = lines.map((l) => l.replace(/^(\{(?!variant)\w+\})+/, ""));
  const skills = said.flatMap(
    (l) => /^\{variant:\d+\}Grants Skill: Level \S+ (.+)$/.exec(l)?.[1] ?? [],
  );
  const rest = said.filter((l) => !l.startsWith("{variant"));
  return skills.length
    ? [...rest, `one of these skills: ${skills.join(", ")}`]
    : rest;
}
const toBase = (name: string, b: RawBase): Base => ({
  name,
  kind: b[0],
  level: b[1],
  needs: b[2],
  implicits: plainLines(b[3]),
  numbers: b[4],
});
export const baseOf = (name: string): Base | null => {
  const b = DATA?.bases[name];
  return b ? toBase(name, b) : null;
};
export const itemClassOf = (base: string): string =>
  ITEM_CLASSES[baseOf(base)?.kind ?? ""] ?? "";

const MAIN: Array<string> = [
  "Dagger",
  "Claw",
  "Bow",
  "Crossbow",
  "Spear",
  "Flail",
  "Talisman",
  "Quarterstaff",
  "One Hand Sword",
  "Two Hand Sword",
  "One Hand Mace",
  "Two Hand Mace",
  "One Hand Axe",
  "Two Hand Axe",
  "Wand",
  "Staff",
  "Sceptre",
];
const OFF = [
  "Dagger",
  "Claw",
  "Wand",
  "Sceptre",
  "Focus",
  "Quiver",
  "Buckler",
  "Targe",
  "Tower Shield",
  "Crest Shield",
  "One Hand Sword",
  "One Hand Mace",
  "One Hand Axe",
];
/** What can go in a slot */
export function kindsIn(slot: string): string[] {
  if (/main hand$/.test(slot)) return MAIN;
  if (/off hand$/.test(slot)) return OFF;
  if (/ring$/.test(slot)) return ["Ring"];
  if (slot === "Body armour") return ["Body Armour"];
  return [slot];
}
const HOLDS_BOTH = /^(Bow|Crossbow|Staff|Quarterstaff|Talisman|Two Hand .*)$/;
/** It leaves no room in the other hand, a quiver aside */
export const bothHands = (kind: string) => HOLDS_BOTH.test(kind);

/** the ones a rune made differ only in their built-in lines */
const PLAIN = /^(?!Rune(forged|mastered|father))/;
export function basesFor(kind: string): Base[] {
  // there are thousands to go through, and one page asks dozens of times
  let list = byKind.get(kind);
  if (!list) {
    list = Object.entries(DATA?.bases ?? {})
      .filter(([name, b]) => b[0] === kind && PLAIN.test(name))
      .map(([name, b]) => toBase(name, b))
      .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    if (DATA) byKind.set(kind, list);
  }
  return list.slice();
}

/** only ever found as a unique */
const NEVER_WHITE = new Set(["Ring", "Golden Visage"]);
/** Only the Genesis Tree makes these, out of Wombgifts. ConquestCapped
 * (12 December 2026), expcarry (10 August 2026) and GamesFuze agree. */
export const TREE_ONLY = new Set([
  "Biostatic Ring",
  "Vitalic Ring",
  "Mnemonic Ring",
  "Kinetic Ring",
  "Oneiric Ring",
  "Grasping Ring",
  "Lament Amulet",
  "Portent Amulet",
  "Absent Amulet",
  "Corona Amulet",
  "Stalking Belt",
  "Invoking Belt",
  "Sinew Belt",
  "Forking Belt",
]);
export interface BasePick {
  /** they suit your class and level, the best first */
  yours: Base[];
  /** the rest of what can be crafted on, by name */
  others: string[];
}
/** Bases to craft on; `names` are the ones there are odds for */
export function basePicks(
  kind: string,
  names: string[],
  className: string,
  level: number,
  /** strength, dexterity, intelligence: what you have, whatever your class */
  own?: [number, number, number],
): BasePick {
  const known = names.filter(
    (n) => !NEVER_WHITE.has(n) && ITEM_BY_REF("ITEM", n)?.length,
  );
  const have = new Set(known);
  const armed = !/^(Ring|Amulet|Belt)$/.test(kind);
  const yours = basesFor(kind)
    .filter(
      (b) =>
        have.has(b.name) &&
        !TREE_ONLY.has(b.name) &&
        b.level <= level &&
        (suits(b, className) ||
          (own != null && b.needs.every((n, i) => n <= own[i]))),
    )
    .sort((a, b) =>
      armed
        ? worthOf(b) - worthOf(a) || b.level - a.level
        : a.name.localeCompare(b.name),
    )
    .slice(0, armed ? 12 : undefined);
  const top = new Set(yours.map((b) => b.name));
  return { yours, others: known.filter((n) => !top.has(n)) };
}

/** Jewellery bases by what their built-in lines add to your build, the most
 * first; the ones that add nothing keep their order behind them. */
export function byBuiltIn<T extends { name: string }>(
  bases: T[],
  worth: (name: string) => number,
): T[] {
  return [...bases].sort((a, b) => worth(b.name) - worth(a.name));
}

const AT = { str: 0, dex: 1, int: 2 };
/** Asks only for attributes the class has plenty of */
export function suits(base: Base, className: string): boolean {
  const kit = KITS[baseClass(className)];
  if (!kit) return true;
  const own = kit.stats.map((s) => AT[s]);
  return base.needs.every((n, i) => n < 20 || own.includes(i));
}
const worthOf = (b: Base) =>
  /^(One|Two) Hand|^(Dagger|Claw|Bow|Crossbow|Spear|Flail|Talisman|Quarterstaff)$/.test(
    b.kind,
  )
    ? (b.numbers[0] ?? 0) * (b.numbers[2] ?? 1)
    : // energy shield comes in smaller numbers than armour and evasion
      (b.numbers[0] ?? 0) + (b.numbers[1] ?? 0) + 3 * (b.numbers[2] ?? 0);

/** what a ring or amulet starts from when nothing else is known */
const COMMON = ["Sapphire Ring", "Crimson Amulet"];
/** The base to begin with: the most armour or damage that this level can use */
/** a base's own line that only does something with these in hand */
const ONLY_WITH: [RegExp, RegExp][] = [
  [/Ammunition Skills|Grenade Skills/, /^Crossbow$/],
  [/Cast Speed/, /^(Wand|Staff|Sceptre|Focus)$/],
  [/damage to Attacks/, /^(?!Wand|Staff|Sceptre|Focus)/],
];
/** whether a base's own lines are of use to someone with these in hand */
export const usedWith = (b: Base, hands: string[]) =>
  !hands.length ||
  ONLY_WITH.every(
    ([line, kinds]) =>
      !b.implicits.some((t) => line.test(t)) ||
      hands.some((k) => kinds.test(k)),
  );
export function bestBase(
  kind: string,
  className: string,
  level: number,
  /** the kinds of weapon in hand, so a belt isn't for someone else's */
  hands: string[] = [],
): Base | null {
  const can = basesFor(kind).filter(
    (b) =>
      b.level <= Math.max(1, level) &&
      !TREE_ONLY.has(b.name) &&
      usedWith(b, hands),
  );
  const fit = can.filter((b) => suits(b, className));
  return (
    can.find((b) => COMMON.includes(b.name)) ??
    [...(fit.length ? fit : can)].sort(
      (a, b) => worthOf(b) - worthOf(a) || b.level - a.level,
    )[0] ??
    null
  );
}

/** The best base you can use for each kind of built-in line: "Ambushing Strikes are
 * Lunaris Boosted" on the one hand, "Gain 10 Life per enemy killed" on the other */
export function withLines(
  kind: string,
  className: string,
  level: number,
): Base[] {
  const best = new Map<string, Base>();
  for (const b of basesFor(kind)) {
    if (!b.implicits.length || b.level > level || TREE_ONLY.has(b.name))
      continue;
    if (!suits(b, className)) continue;
    const line = b.implicits.join("|").replace(/[\d().-]+/g, "#");
    const old = best.get(line);
    if (!old || worthOf(b) > worthOf(old)) best.set(line, b);
  }
  return [...best.values()];
}

/** Every unique for a slot that this class and level can wear */
export function uniquesFor(
  slot: string,
  className: string,
  level: number,
  /** the kinds you use in that hand; all when left out */
  kinds = kindsIn(slot),
): Unique[] {
  return (DATA?.uniques ?? []).flatMap((u) => {
    const base = baseOf(u[1]);
    if (!base || !kinds.includes(base.kind)) return [];
    if (u[2] > level || !suits(base, className)) return [];
    return [toUnique(u, base)];
  });
}
const toUnique = (u: RawUnique, base: Base): Unique => ({
  name: u[0],
  base: u[1],
  kind: base.kind,
  level: u[2],
  implicits: u[3],
  explicits: u[4],
  varies: u[5] === 1,
});
export const uniqueNames = () =>
  [...new Set((DATA?.uniques ?? []).map((u) => u[0]))].sort();
export function uniqueNamed(name: string): Unique | null {
  const u = DATA?.uniques.find((x) => x[0] === name);
  const base = u && baseOf(u[1]);
  return u && base ? toUnique(u, base) : null;
}

/** An item as the game would copy it, with middle rolls; null for an unknown base */
export function textOf(it: {
  rarity: "Rare" | "Unique";
  name: string;
  base: string;
  itemLevel?: number;
  implicits: string[];
  explicits: Array<{ line: string; kind?: "p" | "s" }>;
}): string | null {
  if (!ITEM_BY_REF("ITEM", it.base)?.length) return null;
  return toClipboard({
    rarity: it.rarity,
    name: it.name,
    base: it.base,
    itemLevel: it.itemLevel ?? 82,
    sockets: 0,
    defences: [],
    implicits: it.implicits
      .filter((l) => !/^Grants Skill/i.test(l))
      .map(settleRolls),
    runes: [],
    enchants: [],
    explicits: it.explicits.map((m) => ({ ...m, line: settleRolls(m.line) })),
    corrupted: false,
  });
}
