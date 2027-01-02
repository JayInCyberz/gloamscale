// Liquid Emotions on a jewel: each takes out one mod at random and puts a sure one
// on, like a Perfect Essence on gear. What that does for your build on average, for
// a jewel you copied or one you wear. And the mods only a Preserved Cranium brings.
import type { ParsedItem } from "@/parser";
import type { GloamConfig, WornJewel } from "./config";
import { both, type Gain } from "./gains";
import { plainJewel } from "./gems";
import { JEWEL_ROWS } from "./jewel-data";
import { linesWorth, SEEN, untagged } from "./line-gains";
import { CRANIUM, LIQUIDS } from "./liquid-data";
import { settleRolls } from "./pob";

type Side = "p" | "s";
export interface JewelMod {
  side: Side;
  lines: string[];
  /** it can't be taken out */
  locked?: boolean;
}
/** a prefix that lifts the suffixes, or the other way round: Potent Liquid Ferocity */
const LIFTS = /increased Effect of (Prefixes|Suffixes)$/;
const ROOM = /^\+1 (Prefix|Suffix) Modifier allowed$/;
export const isLiquid = (name: string) => name in LIQUIDS;

/** The prefixes and suffixes of a copied jewel */
export function modsOfJewel(item: Pick<ParsedItem, "rawText">): JewelMod[] {
  const out: JewelMod[] = [];
  let at: JewelMod | null = null;
  for (const l of item.rawText.split(/\r?\n/)) {
    const head = /^\{ (.*?)\b(Prefix|Suffix) Modifier/.exec(l);
    if (head) {
      at = {
        side: head[2] === "Prefix" ? "p" : "s",
        lines: [],
        ...(/Fractured/.test(head[1]) && { locked: true }),
      };
      out.push(at);
    } else if (!l || /^(\{|-{4})/.test(l)) at = null;
    else if (!l.startsWith("(")) at?.lines.push(settleRolls(untagged(l)));
  }
  return out;
}

const refOf = (line: string) =>
  line.replace(/\([\d.]+-[\d.]+\)|\d+(?:\.\d+)?/g, "#").replace(/^\+/, "");
const SIDES = new Map(
  JEWEL_ROWS.map(([side, , , text]) => [refOf(text), side]),
);
/** Those of one you wear, where only the lines are known; null if one is no roll of
 * the lists, since then its side can't be told */
export function modsOfWorn(jewel: WornJewel): JewelMod[] | null {
  const mods = jewel.lines.map((l) => {
    const line = untagged(l);
    const side = SIDES.get(refOf(line));
    return side && { side, lines: [line] };
  });
  return mods.length > 2 && mods.every((m) => m) ? (mods as JewelMod[]) : null;
}

export interface Swap {
  /** what changes on average, damage and survival added up */
  mean: number;
  /** 0-1, how often the jewel is better for it */
  better: number;
  /** its side is full: then it counts as if one of that side went */
  full: boolean;
}
/** What one sure mod does to a jewel. Each of `mods` with what it gives you now. */
export function swapFor(
  mods: Array<{ side: Side; gives: number; locked?: boolean }>,
  puts: Array<{ side: Side; gives: number; lifts?: number }>,
  more: { p?: number; s?: number } = {},
): Swap | null {
  const now = mods.reduce((a, m) => a + m.gives, 0);
  const ends: number[] = [];
  let full = false;
  for (const put of puts) {
    const has = mods.filter((m) => m.side === put.side).length;
    const tight = has >= 2 + (more[put.side] ?? 0);
    full ||= tight;
    for (const out of mods) {
      if (out.locked || (tight && out.side !== put.side)) continue;
      const left = mods.filter((m) => m !== out);
      ends.push(
        left.reduce(
          (a, m) =>
            a + m.gives * (m.side !== put.side ? 1 + (put.lifts ?? 0) : 1),
          put.gives,
        ) - now,
      );
    }
  }
  return ends.length
    ? {
        mean: ends.reduce((a, x) => a + x, 0) / ends.length,
        better: ends.filter((x) => x > SEEN).length / ends.length,
        full,
      }
    : null;
}

export interface LiquidTry {
  name: string;
  lines: string[];
  swap: Swap;
}
/** Every Liquid Emotion on this jewel, what does most first. `left`: how many lines
 * are still being tried */
export function tryLiquids(
  cfg: GloamConfig,
  base: string,
  mods: JewelMod[],
  only?: string,
): { tries: LiquidTry[]; left: number } {
  let left = 0;
  const givesOf = (lines: string[]) => {
    const gain = linesWorth(cfg, lines);
    if (gain === undefined) left += 1;
    return gain ? both(gain) : 0;
  };
  const own = mods.map((m) => ({ ...m, gives: givesOf(m.lines) }));
  const more = { p: 0, s: 0 };
  for (const l of mods.flatMap((m) => m.lines)) {
    const side = ROOM.exec(l)?.[1];
    if (side) more[side === "Prefix" ? "p" : "s"] = 1;
  }
  const has = new Set(mods.flatMap((m) => m.lines.map(refOf)));
  const tries = Object.entries(LIQUIDS).flatMap(([name, all]): LiquidTry[] => {
    if (only && name !== only) return [];
    const on = all.filter(
      ([jewel, , line]) =>
        jewel === base && !ROOM.test(line) && !has.has(refOf(line)),
    );
    const swap = swapFor(
      own,
      on.map(([, side, line]) =>
        LIFTS.test(line)
          ? { side, gives: 0, lifts: parseFloat(settleRolls(line)) / 100 }
          : { side, gives: givesOf([line]) },
      ),
      more,
    );
    return swap ? [{ name, lines: on.map(([, , l]) => l), swap }] : [];
  });
  return {
    tries: tries.sort((a, b) => b.swap.mean - a.swap.mean),
    left,
  };
}

export interface SureRoll {
  name: string;
  /** the jewels it puts this on */
  jewels: string[];
  lines: string[];
  gain: Gain;
}
/** What each of them puts on a jewel, for your build, the most first */
export function rankLiquids(
  cfg: GloamConfig,
  only?: string,
): { rows: SureRoll[]; left: number } {
  let left = 0;
  const rows: SureRoll[] = [];
  for (const [name, all] of Object.entries(LIQUIDS)) {
    if (only && name !== only) continue;
    for (const [jewel, , line] of all) {
      if (LIFTS.test(line) || ROOM.test(line)) continue;
      const same = rows.find((r) => r.name === name && r.lines[0] === line);
      if (same) {
        same.jewels.push(jewel);
        continue;
      }
      const gain = linesWorth(cfg, [line]);
      if (gain === undefined) left += 1;
      else if (gain && both(gain) > SEEN)
        rows.push({ name, jewels: [jewel], lines: [line], gain });
    }
  }
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}
/** The same for the mods of a Preserved Cranium */
export function rankCranium(cfg: GloamConfig) {
  let left = 0;
  const rows = CRANIUM.flatMap(([side, lines]) => {
    const gain = linesWorth(cfg, lines);
    if (gain === undefined) left += 1;
    return gain && both(gain) > SEEN ? [{ side, lines, gain }] : [];
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}

export interface WornTry extends LiquidTry {
  jewel: WornJewel;
}
/** The best of them for each plain jewel you wear, the one that gains most first */
export function wornLiquids(
  cfg: GloamConfig,
  priceOf: (name: string) => number | null,
  budget: number,
  only?: string,
): { tries: WornTry[]; left: number } {
  let left = 0;
  const mine = cfg.character?.code ? cfg.character.jewels : cfg.readJewels;
  const tries = (mine ?? []).filter(plainJewel).flatMap((jewel): WornTry[] => {
    const mods = modsOfWorn(jewel);
    if (!mods) return [];
    const found = tryLiquids(cfg, jewel.base, mods, only);
    left += found.left;
    const best = found.tries.find((t) => {
      const ex = priceOf(t.name);
      return only || (ex != null && ex <= budget);
    });
    return best && best.swap.mean > 0.005 ? [{ ...best, jewel }] : [];
  });
  return {
    tries: tries.sort((a, b) => b.swap.mean - a.swap.mean),
    left,
  };
}
