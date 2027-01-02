// Rare pieces you wear that aren't full: an Exalted Orb adds a mod to them and
// takes nothing away, which makes it about the cheapest gain there is.
import {
  type Element,
  ELEMENTS,
  type GloamConfig,
  type ScoredMod,
  type WornItem,
} from "./config";
import { forYou, resOf, STAT_LABELS } from "./build";
import {
  boneOf,
  fitWorth,
  kindOf,
  landing,
  marksOf,
  type Mod,
  NOT_WEAPON,
  oftenIn,
  poolFor,
  setAtOf,
  swapMod,
} from "./craft";
import { clash } from "./families";
import { PLAIN_TO } from "./bench";
import { itemClassOf } from "./pieces";
import type { PriceOf } from "./runes";
import { styleOf } from "./style";

export interface OneMore {
  slot: string;
  /** how many mods it still takes */
  free: number;
  orb: string;
  /** 0-1, how often the new mod is one that helps you */
  chance: number;
  /** what to hope for, best first: "Life" */
  hope: string[];
  /** what one orb adds on average, in points of the build fit */
  adds: number;
}

/** under this many points a mod is hardly worth a word */
const HELPS = 1;
interface Adder {
  name: string;
  /** the lowest modifier level it brings */
  floor: number;
  /** a bone lets you pick the best of three */
  picks: number;
  bone?: string;
  /** the highest item level it works on */
  upTo?: number;
  /** an omen holds it to prefixes or suffixes */
  side?: "p" | "s";
  /** works with any bone, as an omen for them does */
  anyBone?: boolean;
}
const ORBS: Adder[] = [
  { name: "Exalted Orb", floor: 0, picks: 1 },
  { name: "Greater Exalted Orb", floor: 35, picks: 1 },
  { name: "Perfect Exalted Orb", floor: 50, picks: 1 },
];
/** null for everything that doesn't simply add a mod to a rare */
export function adderOf(name: string): Adder | null {
  const orb = ORBS.find((o) => o.name === name);
  if (orb) return orb;
  const m = /^(Gnawed|Preserved|Ancient) (Rib|Jawbone|Collarbone)$/.exec(name);
  return m
    ? {
        name,
        floor: m[1] === "Ancient" ? 40 : 0,
        picks: 3,
        bone: m[2],
        upTo: m[1] === "Gnawed" ? PLAIN_TO : undefined,
      }
    : null;
}

/** What an omen turns the next Exalted Orb or bone into, and that orb without it */
export function omenAdder(name: string): { with: Adder; plain: Adder } | null {
  const plain = ORBS[0];
  const m = /^Omen of (Sinistral|Dextral) (Exaltation|Necromancy)$/.exec(name);
  if (!m) return null;
  const side = m[1] === "Sinistral" ? "p" : "s";
  const next: Adder =
    m[2] === "Exaltation"
      ? plain
      : { name: "a Preserved bone", floor: 0, picks: 3, anyBone: true };
  return { plain: next, with: { ...next, side } };
}

const shape = (line: string) =>
  line.replace(/\((-?[\d.]+)-(-?[\d.]+)\)|\d+(?:\.\d+)?/g, "#");

/** "Life", "Cold res": the best of what helps */
const hopeOf = (good: Array<{ lines: ScoredMod[]; gain: number }>) =>
  [
    ...new Set(
      [...good]
        .sort((a, b) => b.gain - a.gain)
        .flatMap(({ lines: [main] }) => {
          if (main.key) return [STAT_LABELS[main.key]];
          return main.els.length === 3 ? ["All elemental res"] : [];
        }),
    ),
  ].slice(0, 3);

/** What the tables know of a piece you wear */
function readPiece(w: WornItem, cfg: GloamConfig, kind: string, setAt: number) {
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const now = cfg.res[el];
    if (now != null) base[el] = now - resOf(w.mods, el);
  }
  const has = new Set(
    w.mods.filter((m) => !m.implicit).map((m) => shape(m.text)),
  );
  const all = landing(setAt, itemClassOf(w.base!), !NOT_WEAPON.test(kind));
  const own = all.filter((m) => m.lines.every((l) => has.has(shape(l.text))));
  /** whether one of its mods, but for `gone`, keeps this one off */
  const taken = (group: string, gone: Mod[] = []) =>
    own.some((m) => !gone.includes(m) && clash(m.group, group));
  return { style: styleOf(cfg), base, all, own, taken };
}

export function oneMore(
  w: WornItem,
  cfg: GloamConfig,
  priceOf: PriceOf,
  /** the one you hold, whatever it costs */
  only?: Adder,
): OneMore | null {
  if (w.rarity !== "Rare" || w.corrupted || !w.free || !w.itemLevel || !w.base)
    return null;
  const kind = kindOf(w.base);
  const setAt = setAtOf(w.base);
  if (!kind || setAt == null || kind === "Jewel") return null;

  if (only?.bone && only.bone !== boneOf(kind)) return null;
  if (only?.anyBone && !boneOf(kind)) return null;
  if (only?.upTo && w.itemLevel > only.upTo) return null;

  const { style, base, all, taken } = readPiece(w, cfg, kind, setAt);
  const { vec, worth } = fitWorth(cfg, base, forYou(w.mods, style));
  const before = worth([]);
  const tried = (only ? [only] : ORBS).flatMap(
    ({ name: orb, floor, picks }) => {
      const price = orb === "Exalted Orb" ? 1 : priceOf(orb);
      if (!only && (price == null || price > Math.max(1, cfg.budgetEx / 4)))
        return [];
      const land = poolFor(all, w.itemLevel!, floor)
        .filter(
          (m) =>
            !taken(m.group) &&
            (!only?.side || m.side === only.side) &&
            (!w.open || (m.side === "p" ? w.open.prefixes : w.open.suffixes)),
        )
        .map((m) => {
          const lines = forYou(m.lines, style);
          const v = vec(lines);
          return { m, lines, gain: worth([{ v } as never]) - before };
        });
      if (!land.length) return [];
      const sum = oftenIn(land.map((l) => l.m));
      const adds = land.reduce((a, l) => a + l.gain * oftenIn([l.m]), 0) / sum;
      const good = land.filter((l) => l.gain >= HELPS);
      const share = oftenIn(good.map((l) => l.m)) / sum;
      const chance = 1 - (1 - share) ** picks;
      return [{ orb, land, good, adds, chance }];
    },
  );
  // a dearer orb has to bring clearly more
  const best = tried.reduce<(typeof tried)[0] | null>(
    (a, b) => (!a || b.adds > a.adds * 1.25 ? b : a),
    null,
  );
  if (!best?.good.length) return null;
  return {
    slot: w.slot,
    free: w.free,
    orb: best.orb,
    chance: best.chance,
    hope: hopeOf(best.good),
    adds: best.adds,
  };
}

export interface Reforge {
  slot: string;
  /** the mod to mark, as it stands on the piece */
  out: string;
  /** 0-1, how often what comes is better for you than what goes */
  chance: number;
  hope: string[];
  /** what it adds on average, in points of the build fit */
  adds: number;
}
const MARK_FLOOR = [0, 35, 50];
export const isForgemark = (name: string) =>
  ["Dagger", "Gloves", "Ring"].some((kind) => marksOf(kind)?.includes(name));

/** Crimson Iron, Scarlet Hide and Vermilion Gold stop at item level 64 */
export const isPlainMark = (name: string) =>
  ["Dagger", "Gloves", "Ring"].some((kind) => marksOf(kind)?.[0] === name);

/** The mod of a worn rare that a Forgemark would best be put on */
export function reforge(
  w: WornItem,
  cfg: GloamConfig,
  mark: string,
): Reforge | null {
  if (w.rarity !== "Rare" || w.corrupted || w.locked || !w.itemLevel || !w.base)
    return null;
  const kind = kindOf(w.base);
  const setAt = setAtOf(w.base);
  if (!kind || setAt == null || kind === "Jewel") return null;
  const at = marksOf(kind)?.indexOf(mark) ?? -1;
  if (at < 0 || (at === 0 && w.itemLevel > PLAIN_TO)) return null;

  const { style, base, all, own, taken } = readPiece(w, cfg, kind, setAt);
  const pool = poolFor(all, w.itemLevel, MARK_FLOOR[at]);
  const before = fitWorth(cfg, base, forYou(w.mods, style)).worth([]);
  const tries = w.mods.flatMap((mod) => {
    if (mod.implicit) return [];
    const places = own.filter((m) =>
      m.lines.some((l) => shape(l.text) === shape(mod.text)),
    );
    // part of a mod with two lines, or a line two kinds of mod can give
    const ids = new Set(places.map((m) => m.side + m.group));
    if (ids.size !== 1 || places[0].lines.length !== 1) return [];
    const { side } = places[0];
    const { vec, worth } = fitWorth(
      cfg,
      base,
      forYou(
        w.mods.filter((m) => m !== mod),
        style,
      ),
    );
    const land = pool
      .filter((m) => m.side === side && !taken(m.group, places))
      .map((m) => {
        const lines = forYou(m.lines, style);
        return {
          lines,
          gain: worth([{ v: vec(lines) } as never]) - before,
          often: oftenIn([m]),
        };
      });
    if (!land.length) return [];
    const sum = (list: typeof land) => list.reduce((a, l) => a + l.often, 0);
    const good = land.filter((l) => l.gain >= HELPS);
    return [
      {
        slot: w.slot,
        out: mod.text,
        chance: sum(good) / sum(land),
        hope: hopeOf(good),
        adds: land.reduce((a, l) => a + l.gain * l.often, 0) / sum(land),
      },
    ];
  });
  const best = tries.sort((a, b) => b.adds - a.adds)[0];
  return best && best.adds > 0 && best.chance > 0 ? best : null;
}

export interface Swapped {
  slot: string;
  /** what lands, every time */
  into: string;
  /** 0-1, how often the piece is better for you after it; null when the new mod
   * is one your score doesn't count */
  chance: number | null;
  /** how many mods it picks from */
  of: number;
  /** what it adds on average, in points of the build fit */
  adds: number;
  /** the mods you would rather keep */
  risks: string[];
}
/** A Perfect Essence or an Alloy on a worn rare: one mod goes at random, a sure one comes */
export function swapOn(
  w: WornItem,
  cfg: GloamConfig,
  name: string,
): Swapped | null {
  if (w.rarity !== "Rare" || w.corrupted || !w.itemLevel || !w.base)
    return null;
  const kind = kindOf(w.base);
  const setAt = setAtOf(w.base);
  if (!kind || setAt == null || kind === "Jewel") return null;
  const comes = swapMod(name, setAt, itemClassOf(w.base));
  if (!comes || w.itemLevel < comes.from) return null;
  const { mod } = comes;
  // no room on its side, and then the game lets it be
  if (w.open && !(mod.side === "p" ? w.open.prefixes : w.open.suffixes))
    return null;
  const { style, base, taken } = readPiece(w, cfg, kind, setAt);
  if (taken(mod.group)) return null;
  const mine = w.mods.filter((m) => !m.implicit);
  const fit = fitWorth(cfg, base, []);
  const worth = (mods: ScoredMod[]) =>
    fit.worth([{ v: fit.vec(forYou(mods, style)) } as never]);
  const before = worth(w.mods);
  if (!mine.length) return null;
  const goes = mine.map((m) => ({
    m,
    gain: worth([...w.mods.filter((o) => o !== m), ...mod.lines]) - before,
  }));
  return {
    slot: w.slot,
    into: mod.lines.map((l) => l.text).join(", "),
    chance: mod.lines.some((l) => l.key || l.els.length)
      ? goes.filter((g) => g.gain > 0.2).length / goes.length
      : null,
    of: goes.length,
    adds: goes.reduce((a, g) => a + g.gain, 0) / goes.length,
    risks: goes
      .filter((g) => g.gain <= 0.2)
      .sort((a, b) => a.gain - b.gain)
      .map((g) => g.m.text),
  };
}
