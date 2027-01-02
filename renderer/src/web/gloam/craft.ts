// Is this item worth crafting on, what to try, and when to stop. Three questions:
// for yourself (adviseCraft), to sell it on (craftToSell) and from a bare base
// (fromScratch). bench.ts plays the ways out.
//
// Which mods can land on which base comes from Path of Building's tables, and how
// often from what players counted, so the chances are rough. No Vue
// here, so the rules can be tested alone.
import { clash, setFamilies } from "./families";
import { atOnce, type Steps } from "./in-steps";
import { ItemRarity, ParsedItem } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { WEAPON } from "@/parser/meta";
import {
  Branch,
  finished,
  Outcome,
  Piece,
  LORD_OMENS,
  PLAIN_TO,
  play,
  Side,
  Start,
  Step,
  Tools,
  trace,
  Vec,
  Way,
  waysFrom,
} from "./bench";
import {
  Element,
  ELEMENTS,
  fitOf,
  FitResult,
  GloamConfig,
  RES_CAP,
  RES_KEY,
  RES_TOP,
  resOf,
  ScoredMod,
  scoreLine,
  scoreMods,
  STAT_LABELS,
  weightOf,
} from "./build";

/** side, group, modifier level, affix name, stat lines, where it can appear, how
 * often it comes up, and the same on the kinds (a place in `sets`) where it differs */
export type RawMod = [
  Side,
  string,
  number,
  string,
  string[],
  string[],
  number?,
  Record<string, number>?,
];
export interface CraftData {
  mods: RawMod[];
  bases: Record<string, number>;
  /** what the base is, and its tags */
  sets: Array<[string, string[]]>;
  essences: Array<[string, Record<string, number>]>;
  /** Perfect and special essences, and the Alloys: on a rare item they swap out a random mod */
  swap: Array<[string, Record<string, number>]>;
  /** mods only an Abyss bone brings, with their places in `sets` instead of tags */
  lords?: LordMod[];
  /** the families of a group, where they have another name */
  families?: Record<string, string[]>;
}
type LordMod = [Side, string, number, string, string[], number[]];

let DATA: CraftData | null = null;
export function setCraftData(data: CraftData) {
  DATA = data;
  setFamilies(
    data.families ?? {},
    new Set([...data.mods, ...(data.lords ?? [])].map((m) => m[1])),
  );
}
/** every mod there is, once loaded */
export const rawMods = (): RawMod[] => DATA?.mods ?? [];
let loading: Promise<void> | null = null;
export function loadCraftData(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/craft.json`)
    .then((r) => r.json())
    .then(setCraftData)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export interface Mod {
  side: Side;
  group: string;
  level: number;
  name: string;
  lines: ScoredMod[];
  /** how often it comes up, next to the others */
  often?: number;
}

export interface CraftPlan {
  steps: Step[];
  /** 0-1, how often it ends better than what you wear */
  chance: number;
  /** 0-1, how often it ends worse than it started */
  worse: number;
  /** average and most it costs, in exalted */
  cost: number;
  most: number;
}
/** another way that was played out, for "why not that one" */
export interface OtherWay extends CraftPlan {
  /** what it comes to after the cost, next to the pick */
  net: number;
}

/** The branches of a way: what to do after each step */
export interface Route {
  /** for you to wear, on the piece you wear, to sell on, from a bare base; for the mods you named, from
   * a base or from an item that has most of them */
  kind: "wear" | "own" | "sell" | "new" | "aim" | "half";
  /** one for each step */
  branches: Branch[];
  /** what it is worth to begin with, in the same points as `Branch.from` */
  before: number;
  /** when every step has missed: the way that then pays most often */
  after: {
    /** 0-1, how often it does; the other times you stop */
    often: number;
    plan: CraftPlan;
  } | null;
  /** the same steps without the omens, to see what those buy */
  plain: CraftPlan | null;
}

/** a mod worth hoping for, at the best tier the item can get */
export interface Wanted {
  label: string;
  best: string;
  side: Side;
  key: string | null;
  value: number;
}

export interface CraftAdvice {
  kind: "try" | "stop" | "no";
  title: string;
  why: string;
  plan: CraftPlan | null;
  route: Route | null;
  others: OtherWay[];
  /** the mods worth hoping for that can still land, best first */
  wanted: Wanted[];
  stop: string[];
  /** what the ones that work look like, see Scratch */
  like?: string[][];
}

const NUM = /\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g;

/** "+(41-45)% to Cold Resistance": its average roll, and the line with # for numbers */
function readLine(line: string) {
  const values: number[] = [];
  const ref = line.replace(NUM, (_, lo, hi, one) => {
    values.push(one != null ? Number(one) : (Number(lo) + Number(hi)) / 2);
    return "#";
  });
  const value = values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;
  return { ref, value, mid: ref.replaceAll("#", String(value)) };
}

function toMod(raw: RawMod, itemClass: string, weapon: boolean): Mod {
  const [side, group, level, name, lines] = raw;
  return {
    side,
    group,
    level,
    name,
    lines: lines.map((shown, i) => {
      const { ref, value, mid } = readLine(shown);
      return scoreLine(itemClass, weapon, ref, value, {
        line: mid,
        shown,
        second: i > 0,
      });
    }),
  };
}

/** The first of the mod's tags that the base has decides; "!" means not on those */
export function hasTag(on: string[], tags: string[]) {
  for (const tag of on) {
    if (tag.startsWith("!")) {
      if (tags.includes(tag.slice(1))) return false;
    } else if (tags.includes(tag)) return true;
  }
  return false;
}

/**
 * What an orb can add. A mod whose best tier is under the orb's floor can still
 * come up in its best tier, as long as the item level allows that tier.
 */
export function poolFor(all: Mod[], itemLevel: number, floor: number): Mod[] {
  const top = new Map<string, number>();
  const id = (m: Mod) => `${m.side}|${m.group}`;
  for (const m of all) top.set(id(m), Math.max(top.get(id(m)) ?? 0, m.level));
  return all.filter((m) => {
    const best = top.get(id(m))!;
    return m.level <= itemLevel && m.level >= Math.min(floor, best);
  });
}

const affixes = (item: ParsedItem) =>
  item.newMods.filter(
    (m) => m.info.generation === "prefix" || m.info.generation === "suffix",
  );

const untouchable = (item: ParsedItem) =>
  item.isCorrupted
    ? "It is corrupted, so ordinary orbs no longer work on it."
    : item.isMirrored
      ? "A mirrored item can't be changed."
      : item.isSanctified || item.isUnmodifiable
        ? "This item can't be changed any more."
        : null;

const FORGE: Record<string, [string, string, string]> = {
  weapon: ["Crimson Iron", "Sanguine Iron", "Sovereign Iron"],
  armour: ["Scarlet Hide", "Incurable Hide", "Undying Hide"],
  jewellery: ["Vermilion Gold", "Auric Gold", "Eternal Gold"],
};
const JEWELLERY = /^(Amulet|Ring)$/;

/** What works on this kind of item */
function gearOf(kind: string, weapon: boolean) {
  if (kind === "Jewel") return { bone: null, marks: null };
  if (weapon || kind === "Quiver")
    return { bone: "Jawbone", marks: FORGE.weapon };
  if (JEWELLERY.test(kind))
    return { bone: "Collarbone", marks: FORGE.jewellery };
  if (kind === "Belt") return { bone: "Collarbone", marks: FORGE.armour };
  return { bone: "Rib", marks: FORGE.armour };
}

/** The three Forgemarks for this kind, the one without a lowest level first */
export const marksOf = (kind: string) =>
  gearOf(kind, !NOT_WEAPON.test(kind)).marks;

/** "Rib" for gloves: the bones that work on this kind */
export const boneOf = (kind: string) =>
  gearOf(kind, !NOT_WEAPON.test(kind)).bone;

const classOf = (item: ParsedItem) =>
  /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";

export const landing = (setAt: number, itemClass: string, weapon: boolean) =>
  DATA!.mods
    .filter((m) => canSpawn(m, DATA!.sets[setAt][1]))
    .map((m) => ({
      ...toMod(m, itemClass, weapon),
      often: m[7]?.[setAt] ?? m[6],
    }));

const canSpawn = (raw: RawMod, tags: string[]) => hasTag(raw[5], tags);

/** The item level a Perfect Essence or an Alloy asks for */
export const swapFrom = (name: string, at?: number) =>
  / Alloy$|Sanguar$|^Bloodbound/.test(name)
    ? (DATA?.mods[at ?? -1]?.[2] ?? 0)
    : 72;
/** it does nothing for a build without Runic Ward */
const NEEDS_WARD = /missing Runic Ward/;

/** What an essence or an Alloy puts on each kind of item; null for anything else */
export function essenceMods(name: string) {
  if (!DATA) return null;
  const swaps = DATA.swap.find(([n]) => n === name);
  const at = swaps ?? DATA.essences.find(([n]) => n === name);
  if (!at) return null;
  const on = Object.entries(at[1]).map(([kind, i]) => ({
    kind,
    mods: [DATA!.mods[i][4]],
    from: swaps ? swapFrom(name, i) : 0,
  }));
  return { on, swaps: Boolean(swaps) };
}

/** The mod a Perfect Essence or an Alloy puts on this base, where it can land */
export function swapMod(name: string, setAt: number, itemClass: string) {
  const kind = DATA!.sets[setAt][0];
  const i = DATA!.swap.find(([n]) => n === name)?.[1][kind];
  if (i === undefined || NEEDS_WARD.test(DATA!.mods[i][4][0])) return null;
  return {
    mod: toMod(DATA!.mods[i], itemClass, !NOT_WEAPON.test(kind)),
    from: swapFrom(name, i),
  };
}

/** Every Perfect or special essence and Alloy that works on this base, one for each mod */
export function sureMods(base: string, ilvl: number) {
  const setAt = setAtOf(base);
  if (setAt == null) return [];
  const kind = DATA!.sets[setAt][0];
  return DATA!.swap.flatMap(([name, on]) => {
    const i = on[kind];
    if (i === undefined || swapFrom(name, i) > ilvl) return [];
    const [, group, , , lines] = DATA!.mods[i];
    return NEEDS_WARD.test(lines[0]) ? [] : [{ name, group, kind, lines }];
  });
}

/** "Ulaman's" and "of Ulaman" */
const lordIn = (name: string) =>
  /Ulaman|Amanamu|Kurgal/.exec(name)![0] as keyof typeof LORD_OMENS;
const lordsOn = (setAt: number) =>
  (DATA!.lords ?? []).filter((m) => m[5].includes(setAt));
/** the lords' omens work on weapons, rings and amulets */
const omenedKind = (kind: string, weapon: boolean) =>
  JEWELLERY.test(kind) || (weapon && kind !== "Quiver");

/** What only an Abyss bone can bring on this base, and the omen that asks for it */
export function boneMods(base: string, ilvl: number) {
  const setAt = setAtOf(base);
  if (setAt == null) return [];
  const kind = DATA!.sets[setAt][0];
  const omened = omenedKind(kind, !NOT_WEAPON.test(kind));
  return lordsOn(setAt)
    .filter((m) => m[2] <= ilvl)
    .map(([side, group, , name, lines]) => ({
      side,
      group,
      kind,
      lines,
      lord: lordIn(name),
      omen: omened ? LORD_OMENS[lordIn(name)] : null,
    }));
}

/** every kind of base with its tags: ["Boots", ["armour", "boots", "dex_armour"]] */
export const allSets = () => DATA?.sets ?? [];

/** what the tables call the base: ["armour", "boots", "dex_armour"] */
export const tagsOf = (base: string): string[] | null => {
  const at = setAtOf(base);
  return at == null ? null : DATA!.sets[at][1];
};

/** where a base stands in the tables, null when it isn't in them */
export const setAtOf = (base: string): number | null =>
  DATA?.bases[base] ?? null;

export const idOf = (m: { side: Side; group: string }) =>
  `${m.side}|${m.group}`;

interface OnItem extends Mod {
  locked: boolean;
  crafted: boolean;
  bone: boolean;
  known: boolean;
}
/** The item's own prefixes and suffixes, found back in the tables */
function onItem(item: ParsedItem, all: Mod[]): OnItem[] {
  return affixes(item).map((m) => {
    const side: Side = m.info.generation === "prefix" ? "p" : "s";
    const hit = all.find((a) => a.name === m.info.name && a.side === side);
    return {
      side,
      group: hit?.group ?? m.info.name ?? "",
      level: hit?.level ?? 0,
      name: m.info.name ?? "",
      lines: scoreMods({ ...item, newMods: [m] } as ParsedItem),
      locked: m.info.type === ModifierType.Fractured,
      crafted: m.info.type === ModifierType.Crafted,
      bone: m.info.type === ModifierType.Desecrated,
      known: hit != null,
    };
  });
}

const EL_AT: Record<Element, number> = {
  cold: 1,
  chaos: 2,
  lightning: 3,
  fire: 4,
};

/** Your build's score, the same as fitOf, made quick enough to ask a million times */
export function fitWorth(
  cfg: Pick<GloamConfig, "weights" | "useCaps">,
  base: Partial<Record<Element, number>>,
  fixed: ScoredMod[],
) {
  const vec = (lines: ScoredMod[]): Vec => {
    // starts as fractions, or the engine keeps two kinds of list apart
    const v: Vec = [0.5, 0.5, 0.5, 0.5, 0.5];
    v.fill(0);
    for (const m of lines) {
      if (m.els.length) for (const el of m.els) v[EL_AT[el]] += m.value;
      else if (m.key) v[0] += weightOf(m, cfg.weights) * m.quality;
    }
    return v;
  };
  const each: Vec = [1, 0, 0, 0, 0];
  const room: Vec = [0, Infinity, Infinity, Infinity, Infinity];
  for (const el of ELEMENTS) {
    each[EL_AT[el]] = (cfg.weights[RES_KEY[el]] ?? 0) / RES_TOP[el];
    if (cfg.useCaps && base[el] != null)
      room[EL_AT[el]] = Math.max(0, RES_CAP - base[el]!);
  }
  const [s0, s1, s2, s3, s4] = vec(fixed);
  const [, e1, e2, e3, e4] = each;
  const [, r1, r2, r3, r4] = room;
  // written out, for half the time of a loop over the kinds
  const worth = (mods: Piece[]) => {
    let a = s0;
    let b = s1;
    let c = s2;
    let d = s3;
    let e = s4;
    for (let i = 0; i < mods.length; i += 1) {
      const { v } = mods[i];
      a += v[0];
      b += v[1];
      c += v[2];
      d += v[3];
      e += v[4];
    }
    return (
      a +
      e1 * (b < r1 ? b : r1) +
      e2 * (c < r2 ? c : r2) +
      e3 * (d < r3 ? d : r3) +
      e4 * (e < r4 ? e : r4)
    );
  };
  return { vec, worth };
}

const pullAll = (lines: ScoredMod[]) =>
  lines.reduce((a, m) => a + m.demand * m.quality, 0);

export function toolsFor(
  setAt: number,
  all: Mod[],
  ilvl: number,
  vec: (lines: ScoredMod[], m: Mod) => Vec,
  priceOf: (name: string) => number | null,
  itemClass: string,
  weapon: boolean,
): Tools {
  const kind = DATA!.sets[setAt][0];
  const piece = (m: Mod): Piece => ({
    side: m.side,
    group: m.group,
    level: m.level,
    v: vec(m.lines, m),
  });
  // a mod is in the draw once for every 25 of its weight, the smallest there is
  const tickets = (m: Mod) =>
    Array<Piece>(Math.max(1, Math.round((m.often ?? 1000) / 25))).fill(
      piece(m),
    );
  const pools = new Map<number, Piece[]>();
  const named = (list: CraftData["essences"]) =>
    list.flatMap(([name, on]) =>
      on[kind] === undefined
        ? []
        : [
            {
              name,
              piece: piece(toMod(DATA!.mods[on[kind]], itemClass, weapon)),
            },
          ],
    );
  return {
    pool(floor) {
      if (!pools.has(floor))
        pools.set(floor, poolFor(all, ilvl, floor).flatMap(tickets));
      return pools.get(floor)!;
    },
    essences: named(DATA!.essences),
    swaps: named(
      DATA!.swap.filter(
        ([name, on]) =>
          on[kind] !== undefined &&
          ilvl >= swapFrom(name, on[kind]) &&
          !NEEDS_WARD.test(DATA!.mods[on[kind]][4][0]),
      ),
    ),
    ...gearOf(kind, weapon),
    lords: omenedKind(kind, weapon)
      ? Object.entries(LORD_OMENS).map(([lord, omen]) => ({
          omen,
          pool: lordsOn(setAt)
            .filter((m) => m[2] <= ilvl && lordIn(m[3]) === lord)
            .map(([side, group, level, name, lines]) => ({
              ...piece(
                toMod([side, group, level, name, lines, []], itemClass, weapon),
              ),
              lord,
            })),
        }))
      : [],
    priceOf: (name) => (name === "Exalted Orb" ? 1 : (priceOf(name) ?? null)),
  };
}

const RUNS = 300;
const hasOmen = (steps: Step[]) => steps.some((s) => s.omen);
const hasBone = (steps: Step[]) =>
  steps.some((s) => /(Rib|Jawbone|Collarbone)$/.test(s.use));

/**
 * Plays every way out, then the best few again with more runs, so a lucky streak
 * doesn't choose.
 */
export const pickWay = (
  ways: Way[],
  tryOut: (w: Way, runs: number) => Outcome,
  net: (o: Outcome) => number,
) => atOnce(pickSteps(ways, tryOut, net));
function* pickSteps(
  ways: Way[],
  tryOut: (w: Way, runs: number) => Outcome,
  net: (o: Outcome) => number,
): Steps<Tried[]> {
  function* ranked(list: Way[], runs: number) {
    const out: Array<{ way: Way; net: number }> = [];
    for (const way of list) {
      out.push({ way, net: net(tryOut(way, runs)) });
      yield;
    }
    return out.sort((a, b) => b.net - a.net);
  }
  // most are far off, and a few runs are enough to see that
  const quick = ways.length > 60 ? yield* ranked(ways, RUNS / 4) : null;
  const rough = yield* ranked(
    quick
      ? [
          ...new Set([
            ...quick.slice(0, Math.max(40, ways.length / 8)),
            ...[hasOmen, hasBone].flatMap((is) =>
              quick.filter((t) => is(t.way.steps)).slice(0, 30),
            ),
          ]),
        ].map((t) => t.way)
      : ways,
    RUNS,
  );
  // the best with an omen and with a bone always get their odds worked out, so
  // you can see them even when something plain wins
  const top = rough.slice(0, 12);
  for (const special of [hasOmen, hasBone]) {
    const best = rough.find((t) => special(t.way.steps));
    if (best && !top.includes(best)) top.push(best);
  }
  const out: Tried[] = [];
  for (const { way } of top) {
    const o = tryOut(way, RUNS * 10);
    out.push({ way, ...o, net: net(o) });
    yield;
  }
  return out.sort((a, b) => b.net - a.net);
}
type Tried = Outcome & { way: Way; net: number };

export const planOf = ({
  way,
  chance,
  worse,
  cost,
  most,
}: Tried): CraftPlan => ({
  steps: way.steps,
  chance,
  worse,
  cost,
  most,
});
/** One for each other idea, not the same one with one orb more */
export function otherWays(tried: Tried[]): OtherWay[] {
  const idea = (t: Tried) =>
    t.way.steps
      .map(
        (s) =>
          s.use.replace(
            /^(Greater|Perfect|Lesser|Gnawed|Preserved|Ancient) /,
            "",
          ) + (s.omen ? "+" : ""),
      )
      .filter((u) => !/Transmutation|Augmentation/.test(u))
      .join();
  const seen = new Set(tried.slice(0, 1).map(idea));
  const all = tried
    .slice(1)
    .filter((t) => t.chance >= 0.01 && !seen.has(idea(t)) && seen.add(idea(t)));
  const some = all.filter((t) => t.chance >= 0.03).slice(0, 3);
  const pick = tried[0]?.way.steps ?? [];
  for (const special of [hasOmen, hasBone]) {
    const has = (t: Tried) => special(t.way.steps);
    const best = all.find(has);
    if (best && !special(pick) && !some.some(has)) some.push(best);
  }
  return some.map((t) => ({ ...planOf(t), net: t.net }));
}

/** What to do after each step of the pick */
export function routeOf(
  kind: Route["kind"],
  pick: Tried,
  ways: Way[],
  start: Start,
  tools: Tools,
  score: (mods: Piece[]) => number,
  goal: number,
  /** what reaching the goal is worth, in exalted */
  prize: number,
  /** what may still be spent once every step has missed */
  left: number,
  /** what the way comes to, from an item that is worth `value` now */
  net: (o: Outcome, value: number) => number,
  payoff?: (value: number) => number,
): Route {
  const { branches, missed } = trace(pick.way, start, score, goal, 4000, prize);
  // from what a miss leaves behind, look for the best way all over again
  const again = missed.flatMap((mods) => {
    const from: Start = { ...start, rarity: "rare", mods };
    const value = score(mods);
    const best = waysFrom(from, tools, score)
      .filter((w) => w.most <= left)
      .map((way) => ({
        way,
        net: net(play(way, from, score, goal, 60, payoff), value),
      }))
      .sort((a, b) => b.net - a.net)
      .slice(0, 4)
      .map(({ way }) => {
        const o = play(way, from, score, goal, 600, payoff);
        return { way, ...o, net: net(o, value) };
      })
      .sort((a, b) => b.net - a.net)[0];
    return best && best.net > 0 && best.chance >= 0.05 ? [best] : [];
  });
  const groups = new Map<string, Tried[]>();
  for (const t of again) {
    const id = sayWay(t.way.steps);
    groups.set(id, [...(groups.get(id) ?? []), t]);
  }
  const most = [...groups.values()].sort((a, b) => b.length - a.length)[0];
  const mean = (f: (t: Tried) => number) =>
    most.reduce((a, t) => a + f(t), 0) / most.length;
  const same = hasOmen(pick.way.steps)
    ? ways.find(
        (w) =>
          w.steps.length === pick.way.steps.length &&
          w.steps.every((s, i) => {
            const o = pick.way.steps[i];
            return !s.omen && s.use === o.use && s.upTo === o.upTo;
          }),
      )
    : null;
  const bare = same && play(same, start, score, goal, RUNS * 10, payoff);
  return {
    kind,
    branches,
    before: score(start.mods),
    after: most
      ? {
          often: most.length / missed.length,
          plan: {
            steps: most[0].way.steps,
            chance: mean((t) => t.chance),
            worse: mean((t) => t.worse),
            cost: mean((t) => t.cost),
            most: mean((t) => t.most),
          },
        }
      : null,
    plain: bare && same ? planOf({ way: same, ...bare, net: 0 }) : null,
  };
}

/** Your resistances without the piece in that slot */
function resWithout(cfg: GloamConfig, worn: { mods: ScoredMod[] } | undefined) {
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const r = cfg.res[el];
    if (r != null) base[el] = r - (worn ? resOf(worn.mods, el) : 0);
  }
  return base;
}

/** null for things you don't craft on */
function setOf(item: ParsedItem): number | null {
  if (!DATA || item.isUnidentified || !item.itemLevel) return null;
  if (
    item.rarity !== ItemRarity.Normal &&
    item.rarity !== ItemRarity.Magic &&
    item.rarity !== ItemRarity.Rare
  )
    return null;
  // the item text has to name its prefixes and suffixes
  if (item.rarity !== ItemRarity.Normal && !affixes(item).length) return null;
  const at = DATA.bases[item.info.refName];
  // which mods a jewel can get is not in the tables
  return at == null || DATA.sets[at][0] === "Jewel" ? null : at;
}
const startOf = (
  item: ParsedItem,
  now: OnItem[],
  vec: (lines: ScoredMod[]) => Vec,
): Start => ({
  rarity:
    item.rarity === ItemRarity.Rare
      ? "rare"
      : item.rarity === ItemRarity.Magic
        ? "magic"
        : "normal",
  itemLevel: item.itemLevel!,
  unsure: now.some((m) => !m.known),
  mods: now.map((m) => ({
    side: m.side,
    group: m.group,
    level: m.level,
    v: vec(m.lines),
    locked: m.locked,
    crafted: m.crafted,
    bone: m.bone,
  })),
});
/** What can still land. On a full item an orb first makes room, so all of it. */
function canLand(all: Mod[], ilvl: number, now: OnItem[]) {
  const open = (side: Side) => now.filter((m) => m.side === side).length < 3;
  const full = !open("p") && !open("s");
  return poolFor(all, ilvl, 0).filter(
    (m) => (full || open(m.side)) && !now.some((o) => clash(o.group, m.group)),
  );
}

/** null for things you don't craft on, and for items you can't wear */
export function adviseCraft(
  item: ParsedItem,
  fit: FitResult,
  cfg: GloamConfig,
  /** price in exalted by name, null when unknown */
  priceOf: (name: string) => number | null,
  /** what it could be listed for now, in exalted */
  worth: number | null,
): CraftAdvice | null {
  const setAt = setOf(item);
  // the price card already says what to do with items for other builds
  if (setAt == null || !fit.usable) return null;
  const no = (
    why: string,
    title = "Leave it",
    kind: "no" | "stop" = "no",
  ): CraftAdvice => ({
    kind,
    title,
    why,
    plan: null,
    route: null,
    others: [],
    wanted: [],
    stop: [],
  });
  const blocked = untouchable(item);
  if (blocked) return no(blocked);

  const itemClass = classOf(item);
  const weapon = item.category != null && WEAPON.has(item.category);
  const all = landing(setAt, itemClass, weapon);
  const ilvl = item.itemLevel!;
  const now = onItem(item, all);
  const own = new Set(affixes(item));
  const fixed = scoreMods({
    ...item,
    newMods: item.newMods.filter((m) => !own.has(m)),
  } as ParsedItem);

  // ---- when is it good enough
  const worn = cfg.worn
    .filter((w) => w.slot === fit.slot)
    .find((w) => w.name === fit.wornName);
  const { vec, worth: score } = fitWorth(cfg, resWithout(cfg, worn), fixed);
  const start = startOf(item, now, vec);
  const before = Math.round(score(start.mods) * 10) / 10;
  const beat =
    fit.wornScore != null
      ? Math.max(fit.wornScore * 1.1, fit.wornScore + 0.5)
      : 6;
  // mods that suit you better on a base that leaves you weaker: they have to get
  // better still, or it would be "done" before the first orb
  const goal = fit.upgrade || before >= beat ? before + 1.5 : beat;
  // a first upgrade is worth the whole budget, a better one on top half of it
  const prize = cfg.budgetEx * (fit.upgrade ? 0.5 : 1);
  const keep = Math.max(worth ?? 0, fit.upgrade ? prize : 0);

  if (!fit.upgrade && worth != null && worth >= cfg.budgetEx) {
    return no(
      "It sells for more than your upgrade budget. Sell it and buy a finished piece.",
      "Sell it instead",
      "stop",
    );
  }
  const full = now.length >= 6;
  const wanted = wantedFrom(
    canLand(all, ilvl, now),
    (m) => score([...start.mods, { v: vec(m) } as Piece]) - before,
  );

  const tools = toolsFor(setAt, all, ilvl, vec, priceOf, itemClass, weapon);
  const ways = waysFrom(start, tools, score);
  if (!ways.length) {
    return no("Orb prices aren't loaded yet, so the cost is unknown.", "Wait");
  }
  const inBudget = ways.filter((w) => w.most <= cfg.budgetEx);
  const tried = pickWay(
    inBudget,
    (w, runs) => play(w, start, score, goal, runs),
    (o) => o.chance * prize - o.cost - o.worse * keep,
  );
  const sure = tried[0];
  if (!sure || sure.net <= 0 || sure.chance < 0.05) {
    const hope = Math.max(0, ...tried.map((t) => t.chance));
    return {
      kind: "stop",
      title: fit.upgrade ? "Stop, use it as it is" : "Not worth it",
      wanted: [],
      stop: [],
      others: [],
      route: null,
      plan: null,
      why: fit.upgrade
        ? `It is good enough to wear${fit.lacks?.length ? ` once you have ${fit.lacks.map((l) => `${l.more} more ${l.name === "levels" ? (l.more > 1 ? "levels" : "level") : l.name}`).join(" and ")}` : ""}${full ? " and it is full. Anything that swaps a mod risks more than it is likely to add." : ", and more orbs cost more than they are likely to add."}`
        : !wanted.length
          ? "Nothing you need fits on it."
          : hope < 0.05
            ? "Even good luck would rarely make it an upgrade."
            : `The best way works ${roughly(hope)} times. A finished piece within your budget is the better buy.`,
    };
  }

  const stop = [
    `its fit reaches ${Math.round(goal * 10) / 10} (now ${before})`,
    "the steps above are used up",
  ];
  if (sure.worse >= 0.05) stop.push("it gets worse, rather than chase it back");
  return {
    kind: "try",
    title: "Worth a try",
    why: fit.upgrade
      ? fit.lacks?.length
        ? "It is good enough to wear once you meet its requirements. This could make it better."
        : "It is good enough to wear already. This could make it better."
      : "",
    plan: planOf(sure),
    like: sample(finished(sure.way, start, score, goal, 400), (p) => {
      const at = start.mods.indexOf(p);
      return at < 0 ? linesOf(p, setAt) : now[at].lines.map((l) => l.text);
    }),
    route: routeOf(
      fit.own ? "own" : "wear",
      sure,
      ways,
      start,
      tools,
      score,
      goal,
      prize,
      cfg.budgetEx - sure.cost,
      (o) => o.chance * prize - o.cost,
    ),
    others: otherWays(tried),
    wanted,
    stop,
  };
}

/** The stats that would lift the item most, each at the best tier it can reach */
function wantedFrom(
  pool: Mod[],
  gain: (lines: ScoredMod[]) => number,
  least = 1,
  most = 4,
) {
  const best = new Map<string, { m: Mod; g: number }>();
  for (const m of pool) {
    const g = gain(m.lines);
    const had = best.get(`${m.side}|${m.group}`);
    if (!had || m.level > had.m.level) {
      best.set(`${m.side}|${m.group}`, { m, g });
    }
  }
  const out = [...best.values()]
    .filter((b) => b.g >= least)
    .sort((a, b) => b.g - a.g)
    .slice(0, most)
    .map(({ m }) => {
      const main = m.lines[0];
      return {
        label: main.key
          ? STAT_LABELS[main.key]
          : main.els.length === 3
            ? "All elemental res"
            : main.text,
        best: m.lines.map((l) => l.text).join(", "),
        side: m.side,
        key: main.key,
        value: main.value,
        lines: m.lines,
      };
    });
  // flat, % and hybrid evasion all read "Evasion" otherwise
  return out.map(({ lines, ...w }) =>
    out.filter((o) => o.label === w.label).length > 1
      ? { ...w, label: kindsOf(lines) }
      : w,
  );
}

/** "Flat evasion and % evasion" */
const kindsOf = (lines: ScoredMod[]) =>
  cap(
    [
      ...new Set(
        lines.map((l) => {
          const name = (l.key ? STAT_LABELS[l.key] : l.text).toLowerCase();
          // what is scored as evasion without being any
          const other = /Deflection/.test(l.text) && "deflection";
          return (
            other || `${/% increased/.test(l.text) ? "%" : "flat"} ${name}`
          );
        }),
      ),
    ].join(" and "),
  );

/** a mod buyers look for, at a roll worth paying for */
export const SELLS = 2.5;
const pull = (lines: ScoredMod[]) =>
  Math.max(0, ...lines.map((m) => m.demand * m.quality));

export interface SaleCraft extends CraftPlan {
  /** the gain is clear, not a rounding error on a guess; null without a price */
  pays: boolean | null;
  /** what a finished one must sell for before this pays, in exalted */
  breakEven: number;
  /**
   * What one that lands should sell for, going by how the listings price what is
   * on them. Null without listings: then only the search can tell.
   */
  after: number | null;
  /** on average, after the orbs and the tries that fail */
  profit: number | null;
  route: Route;
  others: OtherWay[];
  wanted: Wanted[];
  /** the good mods it has already */
  has: ScoredMod[];
}

/** Under this a buyer doesn't care that the mod is there */
const WEAK = 1.5;
/** An extra good mod on a guess counts for less than on a listing */
const HOPE = 0.7;
/** Past this many points no listing backs the guess up any more */
const FAR = 9;

/** Finishing an item to sell it on: two good mods already, room for better */
export function craftToSell(
  item: ParsedItem,
  priceOf: (name: string) => number | null,
  worth: number | null,
  budget: number,
  /** how much the price grows with each point of what is on it, from the listings */
  slope = 0.2,
): SaleCraft | null {
  const setAt = setOf(item);
  if (setAt == null || untouchable(item) || item.rarity === ItemRarity.Normal)
    return null;
  const itemClass = classOf(item);
  const weapon = item.category != null && WEAPON.has(item.category);
  const all = landing(setAt, itemClass, weapon);
  const now = onItem(item, all);
  const good = now.filter((m) => pull(m.lines) >= SELLS);
  if (good.length < 2) return null;
  // a weak mod fills a spot and adds nothing to the price
  const vec = (lines: ScoredMod[]): Vec => {
    const all = pullAll(lines);
    return [all >= WEAK ? all : 0, 0, 0, 0, 0];
  };
  const score = (mods: Piece[]) => mods.reduce((a, m) => a + m.v[0], 0);
  const start = startOf(item, now, vec);
  const before = score(start.mods);
  const wanted = wantedFrom(
    canLand(all, item.itemLevel!, now),
    (lines) => pull(lines),
    SELLS,
    6,
  );
  if (!wanted.length) return null;
  const tools = toolsFor(
    setAt,
    all,
    item.itemLevel!,
    vec,
    priceOf,
    itemClass,
    weapon,
  );
  const ways = waysFrom(start, tools, score).filter((w) => w.most <= budget);
  const sells = (value: number) => {
    const d = Math.min(FAR, value - before);
    // half a good mod is no reason to pay more
    const more = d >= SELLS ? d * HOPE : Math.min(0, d);
    return (worth ?? 0) * Math.exp(slope * more);
  };
  const goal = before + SELLS + 0.5;
  const breakEven = (o: Outcome) =>
    (worth ?? 0) + (o.cost + o.worse * (worth ?? 0) * 0.5) / o.chance;
  const tried = pickWay(
    ways,
    (w, runs) => play(w, start, score, goal, runs, sells),
    (o) =>
      worth != null
        ? o.payoff - worth - o.cost
        : o.chance
          ? -breakEven(o)
          : -Infinity,
  );
  const best = tried[0];
  if (!best || best.chance < 0.05) return null;
  // without a price, one that lands has to pay for the tries that don't
  const prize =
    worth == null
      ? (1.5 * best.cost) / best.chance
      : Math.max(0, best.landed - worth);
  return {
    ...planOf(best),
    route: routeOf(
      "sell",
      best,
      ways,
      start,
      tools,
      score,
      goal,
      prize,
      budget - best.cost,
      (o, value) =>
        worth == null
          ? o.chance * prize - o.cost
          : o.payoff - sells(value) - o.cost,
      sells,
    ),
    breakEven: breakEven(best),
    after: worth == null ? null : best.landed,
    profit: worth == null ? null : best.net,
    pays: worth == null ? null : best.net >= Math.max(1, 0.5 * best.cost),
    others: otherWays(tried),
    wanted,
    has: good.map((m) => m.lines[0]),
  };
}

export interface ScratchPlan extends CraftPlan {
  /** bases and orbs together until one works, on average */
  total: number;
}
export interface Scratch {
  goal: number;
  /** what you wear now scores this */
  worn: number | null;
  ways: ScratchPlan[];
  wanted: Wanted[];
  route: Route | null;
  /** what finished ones look like, as mod lines: five between plain and good */
  like: string[][];
}

/** how much of a list of mods is this part of it, by how often each comes up */
export const oftenIn = (list: Mod[]) =>
  list.reduce((sum, m) => sum + (m.often ?? 1000), 0);

const sample = (ends: Piece[][], lines: (p: Piece) => string[]) =>
  ends.length
    ? [0.1, 0.3, 0.5, 0.7, 0.9].map((q) =>
        ends[Math.floor(q * ends.length)].flatMap(lines),
      )
    : [];
/** The lines of a mod that landed, as the tables write them */
function linesOf(p: Piece, setAt: number): string[] {
  const [kind, tags] = DATA!.sets[setAt];
  const is = (m: RawMod | LordMod) =>
    m[0] === p.side && m[1] === p.group && m[2] === p.level;
  if (p.lord)
    return lordsOn(setAt).find((m) => is(m) && lordIn(m[3]) === p.lord)![4];
  const sure = p.crafted
    ? [...DATA!.essences, ...DATA!.swap].flatMap(([, on]) =>
        on[kind] === undefined ? [] : [DATA!.mods[on[kind]]],
      )
    : [];
  return (sure.find(is) ??
    DATA!.mods.find((m) => is(m) && canSpawn(m, tags)) ??
    DATA!.mods.find(is))![4];
}

/** Names of the bases of one kind, for the picker */
export function basesOf(kind: string): string[] {
  if (!DATA) return [];
  return Object.entries(DATA.bases)
    .filter(([, at]) => DATA!.sets[at][0] === kind)
    .map(([name]) => name)
    .sort();
}
export const kindOf = (base: string): string | null => {
  const at = DATA?.bases[base];
  return at == null ? null : DATA!.sets[at][0];
};

/** The fit of what you wear in a slot; null for an empty one */
export function wornFit(cfg: GloamConfig, slot: string): number | null {
  const worn = cfg.worn.find((w) => w.slot === slot);
  return worn
    ? fitOf(worn.mods, cfg.weights, resWithout(cfg, worn), cfg.useCaps)
    : null;
}

/** From a white base to something better than what you wear in that slot */
export const fromScratch = (...about: Parameters<typeof scratchSteps>) =>
  atOnce(scratchSteps(...about));
export function* scratchSteps(
  base: string,
  itemClass: string,
  itemLevel: number,
  slot: string,
  cfg: GloamConfig,
  priceOf: (name: string) => number | null,
  /** what a white one of these costs, in exalted */
  basePrice: number,
): Steps<Scratch | null> {
  const setAt = DATA?.bases[base];
  if (setAt == null) return null;
  const kind = DATA!.sets[setAt][0];
  const weapon = !NOT_WEAPON.test(kind);
  const all = landing(setAt, itemClass, weapon);
  const worn = cfg.worn.find((w) => w.slot === slot);
  const res = resWithout(cfg, worn);
  const { vec, worth: score } = fitWorth(cfg, res, []);
  const now = wornFit(cfg, slot);
  const goal = now == null ? 6 : Math.max(now * 1.1, now + 0.5, 6);
  const start: Start = { rarity: "normal", mods: [], itemLevel };
  const wanted = wantedFrom(
    poolFor(all, itemLevel, 0),
    (m) => score([{ v: vec(m) } as Piece]),
    1,
    6,
  );
  const tools = toolsFor(
    setAt,
    all,
    itemLevel,
    vec,
    priceOf,
    itemClass,
    weapon,
  );
  const total = (o: Outcome) =>
    o.chance ? (o.cost + basePrice) / o.chance : Infinity;
  const ways = waysFrom(start, tools, score);
  const picked = yield* pickSteps(
    ways,
    (w, runs) => play(w, start, score, goal, runs),
    (o) => -total(o),
  );
  const tried = picked.filter((t) => t.chance >= 0.01);
  const first = tried[0];
  return {
    like: first
      ? sample(finished(first.way, start, score, goal, 400), (p) =>
          linesOf(p, setAt),
        )
      : [],
    goal: Math.round(goal * 10) / 10,
    worn: now,
    wanted,
    // giving up means a new base, so reaching the goal saves you that
    route: first
      ? routeOf(
          "new",
          first,
          ways,
          start,
          tools,
          score,
          goal,
          total(first),
          total(first),
          (o) => o.chance * total(first) - o.cost,
        )
      : null,
    ways: first
      ? [planOf(first), ...otherWays(tried)].map((p) => ({
          steps: p.steps,
          chance: p.chance,
          worse: p.worse,
          cost: p.cost,
          most: p.most,
          total: (p.cost + basePrice) / p.chance,
        }))
      : [],
  };
}
export const NOT_WEAPON =
  /^(Amulet|Belt|Body Armour|Boots|Buckler|Focus|Gloves|Helmet|Jewel|Quiver|Ring|Targe|Tower Shield|Crest Shield)$/;

/** One line for the price window */
export function craftLine(a: CraftAdvice, fmtEx: (ex: number) => string) {
  if (!a.plan) return `${a.title}. ${a.why}`;
  const steps = sayWay(a.plan.steps);
  return `${a.title}: ${steps}. Works ${roughly(a.plan.chance)} times, costs ${fmtEx(a.plan.most)} at most.`;
}

const many = (name: string) =>
  /(Iron|Hide|Gold)$/.test(name) ? name : `${name}s`;
/** "Omen of Whittling with up to 2 Chaos Orbs, then ..." */
export const sayStep = (s: Step) =>
  `${s.upTo > 1 ? `up to ${s.upTo} ${many(s.use)}` : s.use}${s.omen ? ` with ${s.omen}` : ""}`;
export const sayWay = (steps: Step[]) => steps.map(sayStep).join(", then ");

/** "about 1 in 4": more digits would claim more than anyone knows */
export function roughly(chance: number): string {
  if (chance >= 0.95) return "nearly 10 in 10";
  if (chance >= 0.62) return `about ${Math.round(chance * 10)} in 10`;
  if (chance >= 0.4) return "about 1 in 2";
  if (!(chance >= 0.001)) return "under 1 in 1,000";
  return `about 1 in ${Math.round(1 / chance).toLocaleString("en-US")}`;
}

/** What to do when a step misses: go on, go on only with a good one, or stop */
export function onMiss(
  r: Route,
  i: number,
  fmtEx: (ex: number) => string,
): string {
  const quit = {
    wear: "stop and check it: list it, keep it or skip it",
    own: "stop and keep wearing it until a better one turns up",
    sell: "stop and list it for what a new check says",
    new: "start over on a new base",
    aim: "throw it away and start on a new base",
    half: "stop, list it for what a check says and look for another one",
  }[r.kind];
  const b = r.branches[i];
  if (i === r.branches.length - 1) {
    if (!r.after) return cap(`${quit}. More orbs cost more than they gain.`);
    const { often, plan } = r.after;
    const next = `${sayWay(plan.steps)}. That works ${roughly(plan.chance)} times and costs ${fmtEx(plan.cost)} on average`;
    return often > 0.9
      ? `Try ${next}.`
      : `${cap(roughly(often))} times it still pays to try ${next}. A new check tells you. Otherwise ${quit}.`;
  }
  if (!b.goOn) return cap(`${quit}. Going on costs more than it can gain.`);
  const then = `From there it works ${roughly(b.later)} times.`;
  if (b.from == null) return `Go on with step ${i + 2}. ${then}`;
  return `Go on with step ${i + 2} only if ${needs(r, b.from)}, ${roughly(b.goOn)} times. ${then} Otherwise ${quit}.`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
function needs(r: Route, from: number) {
  if (r.kind === "aim" || r.kind === "half") {
    const n = Math.max(1, Math.ceil(from - 0.01));
    return n === 1
      ? "it has at least one of your mods"
      : `it has ${n} or more of your mods`;
  }
  if (r.kind !== "sell") {
    if (r.before < 0.1 && from < 0.5) return "a mod you can use landed";
    return `its fit is ${Math.floor(from * 10) / 10} or more`;
  }
  return from > r.before + 0.5
    ? "it got a mod from the list below"
    : from > r.before - 1
      ? "it still has its good mods"
      : "it kept most of its good mods";
}

/** What the omens of a way buy, against the same steps without them */
export function omenLine(
  plan: CraftPlan,
  plain: CraftPlan,
  fmtEx: (ex: number) => string,
): string {
  const extra = Math.max(0, plan.cost - plain.cost);
  const worse =
    plain.worse - plan.worse >= 0.05
      ? ` Without it the item gets worse ${roughly(plain.worse)} times, with it ${plan.worse < 0.05 ? "hardly ever" : roughly(plan.worse)}.`
      : "";
  return `With the omen it works ${roughly(plan.chance)} times, without it ${roughly(plain.chance)}. The omen adds ${fmtEx(extra)} to the cost.${worse}`;
}

/** What a step does, and why it is the one to use here */
export function stepDoes(s: Step): string {
  return [orbDoes(s.use, s.omen), s.omen && omenDoes(s.omen)]
    .filter(Boolean)
    .join(" ");
}

export function omenDoes(name: string): string {
  const lord = Object.entries(LORD_OMENS).find(([, n]) => n === name)?.[0];
  if (lord)
    return `The omen makes one of the three a mod of ${lord}, which only bones can bring.`;
  if (/Whittling/.test(name))
    return "The omen makes it take the mod with the lowest level, so your good high ones are safe.";
  const side = /Sinistral/.test(name)
    ? "prefix"
    : /Dextral/.test(name)
      ? "suffix"
      : null;
  if (!side) return "";
  return /Exaltation|Necromancy/.test(name)
    ? `The omen makes it a ${side}, because that is where the mods you want are.`
    : `The omen makes it take a ${side}, so your ${side === "prefix" ? "suffixes" : "prefixes"} are safe.`;
}

/** What an orb does. With an omen on it, what it takes away is no longer random. */
export function orbDoes(name: string, omen?: string): string {
  const grade = /^(Greater|Perfect) (?!Essence)/.exec(name)?.[1];
  const floor = grade
    ? ` The ${grade.toLowerCase()} kind can't roll the lowest tiers, which is what you pay extra for.`
    : "";
  if (/Transmutation/.test(name))
    return `Makes a normal item magic, with one random mod. The cheapest way to see if something good lands.${floor}`;
  if (/Augmentation/.test(name))
    return `Adds a second mod to a magic item. It never removes the first one.${floor}`;
  if (/Regal/.test(name))
    return `Makes a magic item rare and adds a mod. Both mods it has stay.${floor}`;
  if (/Alchemy/.test(name))
    return "Makes a normal item rare with four random mods.";
  if (/Exalted/.test(name))
    return `Adds one random mod to an open spot. Nothing you have can be lost, so it goes before anything that swaps mods.${floor}`;
  if (/Chaos/.test(name))
    return `Takes one ${omen ? "" : "random "}mod away and adds a random one.${omen ? "" : " It can take the best one, so this only pays when most of the mods are bad."}${floor}`;
  if (/Rib|Jawbone|Collarbone/.test(name))
    return `Adds one hidden mod. You reveal it at the Well of Souls and pick the best of three, which beats a blind orb. ${omen && Object.values(LORD_OMENS).includes(omen) ? "" : "It can also offer special mods that only bones have, and those are not in the odds here. "} An item can only get this once.${/Ancient/.test(name) ? " The ancient kind leaves out mods under level 40." : /Gnawed/.test(name) ? ` The gnawed kind only works up to item level ${PLAIN_TO}.` : ""}`;
  if (/(Iron|Hide|Gold)$/.test(name))
    return `Marks a mod you choose. The Reforging Bench turns it into a random one of the same side, locked for good. An item can be reforged only once, so mark every bad mod first.${/Sanguine|Incurable|Auric/.test(name) ? " This kind only gives mods of level 35 or more." : /Sovereign|Undying|Eternal/.test(name) ? " This kind only gives mods of level 50 or more." : ` This kind only works up to item level ${PLAIN_TO}.`}`;
  if (
    /^Perfect Essence|^Bloodbound|Essence of (Hysteria|Delirium|Horror|Insanity|the Sanguar)| Alloy$/.test(
      name,
    )
  )
    return `Takes one ${omen ? "" : "random "}mod away and puts in the one it names, every time.`;
  if (/Essence/.test(name))
    return "The mod it names always lands. What it misses by is how high it rolls and what else is on the piece.";
  return "";
}
