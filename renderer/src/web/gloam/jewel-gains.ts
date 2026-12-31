// A jewel on your whole build: which rolls do most, and is this one better than
// the weakest you wear. Time-Lost jewels and uniques work on the tree around
// them, so their lines alone say nothing.
import type { ParsedItem } from "@/parser";
import { ItemCategory, ItemRarity } from "@/parser";
import type { GloamConfig, WornJewel } from "./config";
import { both, type Gain, sayGain } from "./gains";
import { plainJewel } from "./gems";
import { JEWEL_ROWS } from "./jewel-data";
import type { JewelBase } from "./jewel-wish";
import { linesGain, linesOf, SEEN } from "./line-gains";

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
  /** you wear no jewel, and this one is worth a socket */
  first: boolean;
}
export function jewelFit(
  cfg: GloamConfig,
  item: ParsedItem,
): JewelFit | undefined {
  if (!cfg.character?.code) return undefined;
  const gain = linesGain(cfg, linesOf(item.rawText));
  const worn = wornGains(cfg);
  if (!gain || !worn) return undefined;
  const weakest = worn[0] ?? null;
  return {
    gain,
    weakest,
    first: !cfg.character.jewels?.length && both(gain) >= 0.02,
    better: weakest != null && both(gain) >= both(weakest.gain) + 0.01,
  };
}
export const sayJewel = ({ gain, weakest, better, first }: JewelFit) =>
  weakest && better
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
