// A jewel on your whole build: which rolls do most, and is this one better than
// the weakest you wear. Time-Lost jewels and uniques work on the tree around
// them, so their lines alone say nothing.
import type { ParsedItem } from "@/parser";
import { ItemCategory, ItemRarity } from "@/parser";
import type { GloamConfig, WornJewel } from "./config";
import { both, type Gain, sayGain } from "./gains";
import { jewelSockets, plainJewel } from "./gems";
import { JEWEL_ROWS } from "./jewel-data";
import type { JewelBase } from "./jewel-wish";
import { linesGain, linesGuess, linesOf, SEEN } from "./line-gains";
import { socketsOf, type TreeData } from "./tree";

export const isPlainJewel = (item: ParsedItem) =>
  item.category === ItemCategory.Jewel &&
  item.rarity !== ItemRarity.Unique &&
  !item.isUnidentified &&
  plainJewel({ base: item.info.refName, rarity: "RARE" });

export interface WornGain {
  jewel: WornJewel;
  gain: Gain;
}
/** Your plain jewels, the weakest first; undefined while they are worked out */
export function wornGains(cfg: GloamConfig): WornGain[] | undefined {
  const mine = (cfg.character?.jewels ?? []).filter(plainJewel);
  const all = mine.map((jewel) => ({
    jewel,
    gain: linesGain(cfg, jewel.lines),
  }));
  if (all.some((j) => !j.gain)) return undefined;
  return (all as WornGain[]).sort((a, b) => both(a.gain) - both(b.gain));
}

export interface JewelFit {
  gain: Gain;
  weakest: WornGain | null;
  /** clearly more than your weakest */
  better: boolean;
  /** a socket on your tree is free for it, or you wear no jewel, and it is worth one */
  first: boolean;
  /** jewel sockets on your tree with nothing in them, 0 when not known */
  empty: number;
  /** without a build code: off the panel and the weapons read in */
  guess?: boolean;
}
/** Jewel sockets on your tree with nothing in them; null while that can't be told */
export function emptySockets(
  cfg: GloamConfig,
  data: TreeData | undefined,
): number | null {
  const spec = cfg.myTree?.spec;
  if (!data || !spec || !cfg.character?.jewels) return null;
  return jewelSockets(cfg, socketsOf(data, spec).held).empty;
}

export function jewelFit(
  cfg: GloamConfig,
  item: ParsedItem,
  /** from emptySockets */
  empty: number | null = null,
): JewelFit | undefined {
  if (!cfg.character?.code) {
    const gain = linesGuess(cfg, linesOf(item.rawText));
    return gain
      ? {
          gain,
          weakest: null,
          better: false,
          first: both(gain) >= 0.03,
          empty: 0,
          guess: true,
        }
      : undefined;
  }
  const gain = linesGain(cfg, linesOf(item.rawText));
  const worn = wornGains(cfg);
  if (!gain || !worn) return undefined;
  const weakest = worn[0] ?? null;
  // a free socket takes it without giving anything up
  const free = empty ?? 0;
  return {
    gain,
    weakest,
    empty: free,
    first: (free > 0 || !cfg.character.jewels?.length) && both(gain) >= 0.02,
    better: weakest != null && both(gain) >= both(weakest.gain) + 0.01,
  };
}
export const sayJewel = ({
  gain,
  weakest,
  better,
  first,
  empty,
  guess,
}: JewelFit) =>
  guess
    ? `About ${sayGain(gain)}, in a jewel socket on your tree. Compare it with the weakest jewel you wear.`
    : first && empty
      ? `About ${sayGain(gain)}. You have ${empty === 1 ? "an empty jewel socket" : `${empty} empty jewel sockets`} on your tree, so it goes straight in.`
      : weakest && better
        ? `About ${sayGain(gain)}. Your ${weakest.jewel.name} gives ${sayGain(weakest.gain)}.`
        : first
          ? `About ${sayGain(gain)}. You wear no jewel yet, so it only takes a jewel socket on your tree.`
          : `About ${sayGain(gain)}.`;

export interface JewelRow {
  side: "p" | "s";
  bases: JewelBase[];
  line: string;
  gain: Gain;
}
/** Every roll a new jewel can have, at its best, the most first */
export function rankJewels(cfg: GloamConfig): {
  rows: JewelRow[];
  left: number;
} {
  let left = 0;
  const rows = JEWEL_ROWS.flatMap(([side, bases, , text, top]): JewelRow[] => {
    const line = text.replace("#", String(top));
    const gain = linesGain(cfg, [line]);
    if (!gain) left++;
    return gain && both(gain) > SEEN
      ? [{ side, bases: bases as JewelBase[], line, gain }]
      : [];
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}
