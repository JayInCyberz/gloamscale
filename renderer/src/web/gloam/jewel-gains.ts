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

const NOTHING: Gain = { damage: 0, survival: 0 };
export interface WornGain {
  jewel: WornJewel;
  gain: Gain;
  /** without a build code: how many of its mods have no number */
  blind?: number;
}
/** Your plain jewels, the weakest first; undefined while they are worked out */
export function wornGains(cfg: GloamConfig): WornGain[] | undefined {
  const code = Boolean(cfg.character?.code);
  const mine = code ? cfg.character?.jewels : cfg.readJewels;
  const all = (mine ?? []).filter(plainJewel).map((jewel) => ({
    jewel,
    gain: code
      ? linesGain(cfg, jewel.lines)
      : (linesGuess(cfg, jewel.lines) ?? NOTHING),
    blind: code
      ? 0
      : jewel.lines.filter((l) => {
          const g = linesGuess(cfg, [l]);
          return !g || Math.abs(both(g)) <= SEEN;
        }).length,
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
  /** it is one of those you read in */
  own?: boolean;
  /** how many of the jewels you read in have a mod without a number */
  blind?: number;
  /** a character made from your gear, with none of your jewels read in */
  unread?: boolean;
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
    const lines = linesOf(item.rawText);
    const gain = linesGuess(cfg, lines);
    const worn = wornGains(cfg) ?? [];
    const own = worn.some((w) => w.jewel.lines.join() === lines.join());
    // one with a mod that has no number may well be worth more than it looks
    const sure = worn.filter((w) => !w.blind);
    const weakest = own ? null : (sure[0] ?? null);
    return gain
      ? {
          gain,
          weakest,
          own,
          blind: worn.length - sure.length,
          better: weakest != null && both(gain) >= both(weakest.gain) + 0.01,
          first: !own && !weakest && both(gain) >= 0.03,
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
  const unread = cfg.character.made != null && !cfg.character.jewels?.length;
  return {
    ...(unread && { unread, guess: true }),
    gain,
    weakest,
    empty: unread ? 0 : free,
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
  own,
}: JewelFit) =>
  own
    ? `You wear this jewel. It gives you about ${sayGain(gain)}.`
    : guess && !weakest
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
