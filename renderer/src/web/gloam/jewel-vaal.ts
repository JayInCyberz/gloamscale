// What a Vaal Orb can put on a jewel, and what Yugul's Orb of Sacrifice makes of it
// afterwards. The list is poe2db's for jewels; what can happen is from
// conquestcapped.com (corruption), both read on 2027-01-02.
import type { ParsedItem } from "@/parser";
import type { GloamConfig } from "./config";
import { both, type Gain } from "./gains";
import { modsOfJewel } from "./jewel-liquids";
import { linesWorth } from "./line-gains";
import { settleRolls } from "./pob";
import { raisedOnJewel, raisesIn } from "./sacrifice";
import { RAISED_JEWEL } from "./sacrifice-data";

export const YUGUL = "Yugul's Orb of Sacrifice";
/** no number shows what these do */
export const IMMUNE = [
  "Corrupted Blood cannot be inflicted on you",
  "Cannot be Blinded",
  "You cannot be Hindered",
  "Immune to Maim",
];

export interface VaalJewelRow {
  line: string;
  gain: Gain;
  to: string;
  then: Gain;
}
/** Each enchantment that helps your build, the most first, and raised */
export function rankJewelVaal(cfg: GloamConfig): {
  rows: VaalJewelRow[];
  left: number;
} {
  let left = 0;
  const rows = Object.entries(RAISED_JEWEL).flatMap(
    ([line, to]): VaalJewelRow[] => {
      const gain = linesWorth(cfg, [settleRolls(line)]);
      const then = linesWorth(cfg, [settleRolls(to)]);
      if (gain === undefined || then === undefined) left += 1;
      return gain && then && both(then) > 0.002
        ? [{ line, gain, to, then }]
        : [];
    },
  );
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}

export interface JewelSacrifice {
  line: string;
  to: string;
  of: number;
  /** damage and survival added up, with the mod that goes counted */
  mean: number;
  better: number;
  /** the mod that hurts most to lose, and what then comes of it */
  worst: { mod: string; sum: number };
}
/** Its enchantments raised, each against one random mod lost */
export function tryYugul(
  cfg: GloamConfig,
  item: Pick<ParsedItem, "rawText">,
): { rows: JewelSacrifice[]; left: number } {
  let left = 0;
  const worth = (lines: string[]) => {
    const gain = linesWorth(cfg, lines);
    if (gain === undefined) left += 1;
    return gain ? both(gain) : 0;
  };
  // a fractured one can't be taken out
  const outs = modsOfJewel(item)
    .filter((m) => !m.locked)
    .map((m) => ({ mod: m.lines.join(", "), gives: worth(m.lines) }));
  if (!outs.length) return { rows: [], left };
  const rows = raisesIn(item.rawText, raisedOnJewel).map((r) => {
    const up = worth([settleRolls(r.to)]) - worth([r.line]);
    const ends = outs
      .map((o) => ({ mod: o.mod, sum: up - o.gives }))
      .sort((a, b) => a.sum - b.sum);
    return {
      line: r.line,
      to: r.to,
      of: ends.length,
      mean: ends.reduce((a, e) => a + e.sum, 0) / ends.length,
      better: ends.filter((e) => e.sum > 0.002).length / ends.length,
      worst: ends[0],
    };
  });
  return { rows: rows.sort((a, b) => b.mean - a.mean), left };
}
