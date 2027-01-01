// Bloodmarks: the crafting of this league. A Bloodvial puts one on a rare item in
// place of a suffix you choose, and the Reforging Bench turns it into one of a few
// mods nothing else brings. The mods come from the game's own data. How it works is
// from ConquestCapped, poe2crafting.com and RankedBoost, December 2026.
import { ItemRarity, type ParsedItem } from "@/parser";
import { BLOODMARKS } from "./bloodmarks-data";
import type { Element, GloamConfig, ScoredMod } from "./build";
import { fitOf, forYou, REPLACEABLE, scoreMods } from "./build";
import { hasTag } from "./craft";
import { styleOf } from "./style";

export const MARK_LEVEL = 65;
export const MARK_SOURCES = [
  [
    "ConquestCapped, reforging",
    "https://conquestcapped.com/guides/path-of-exile-2/fractured-reforging/",
  ],
  [
    "poe2crafting.com, forgemarks",
    "https://poe2crafting.com/guides/poe2-reforging-bench-forgemarks",
  ],
] as const;

export interface VialPick {
  vial: string;
  /** the lines of each mod it can become */
  mods: string[][];
}

/** What can come of it on a base with these tags, by vial; the shortest list first */
export function vialsFor(tags: string[]): VialPick[] {
  const out = new Map<string, string[][]>();
  for (const [vials, lines, on] of BLOODMARKS) {
    if (!hasTag(on, tags)) continue;
    for (const v of vials) out.set(v, [...(out.get(v) ?? []), lines]);
  }
  return [...out]
    .map(([vial, mods]) => ({ vial, mods }))
    .sort((a, b) => a.mods.length - b.mods.length);
}

/** Why a Bloodvial doesn't work on this one; null when it does */
export function noVial(item: ParsedItem): string | null {
  if (item.rarity !== ItemRarity.Rare) return "It works on rare items only.";
  if (item.isCorrupted || item.isMirrored || item.isSanctified)
    return "This item can't be changed any more.";
  if (item.isFractured)
    return "It has a fractured mod, and then no Bloodvial works on it.";
  if ((item.itemLevel ?? 0) < MARK_LEVEL)
    return `Its mods need item level ${MARK_LEVEL}.`;
  if (!item.newMods.some((m) => m.info.generation === "suffix"))
    return "It has no suffix to give up.";
  return null;
}

/** The suffix you would miss least, by what the item is worth to you without it */
export function weakestSuffix(
  item: ParsedItem,
  cfg: GloamConfig,
  /** your resistances without the piece you wear there */
  base: Partial<Record<Element, number>>,
): { text: string; costs: number } | null {
  const all = forYou(scoreMods(item), styleOf(cfg));
  const fit = (mods: ScoredMod[]) =>
    fitOf(mods, cfg.weights, base, cfg.useCaps);
  const whole = fit(all);
  let at = 0;
  let best: { text: string; costs: number } | null = null;
  for (const mod of item.newMods) {
    if (REPLACEABLE.has(mod.info.type)) continue;
    const lines = all.slice(at, (at += mod.stats.length));
    if (mod.info.generation !== "suffix") continue;
    const costs = whole - fit(all.filter((m) => !lines.includes(m)));
    if (!best || costs < best.costs)
      best = { text: lines.map((m) => m.text).join(", "), costs };
  }
  return best;
}

/** A line at its middle roll: "(10-12)%" becomes "11%" */
export const midRoll = (line: string) =>
  line.replace(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g, (_, a, b) =>
    String(Math.round((Number(a) + Number(b)) * 5) / 10),
  );
