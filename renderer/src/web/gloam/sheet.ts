// The item sheet on the browser page, and the few words of the tag in the game.
// No Vue here, so the rules can be tested alone.
import { ItemRarity, ParsedItem } from "@/parser";
import {
  Disposal,
  Element,
  ELEMENTS,
  fitOf,
  FitResult,
  GloamConfig,
  REPLACEABLE,
  resOf,
  ScoredMod,
  scoreMods,
  slotWords,
  STAT_LABELS,
  Verdict,
  WornItem,
} from "./build";
import { CraftAdvice, roughly, SELLS } from "./craft";

export type Rating = "good" | "average" | "bad";

export interface ModRow {
  text: string;
  /** "prefix", "suffix", "implicit"... */
  side: string;
  tier: number | null;
  /** the numbers this tier can roll, and where this one sits, 0 to 1 */
  range: { min: number; max: number; at: number } | null;
  sell: Rating;
  /** null when you can't wear the item */
  you: Rating | null;
}

/** The piece it is compared with, and your resistances without it */
export function wornBy(fit: FitResult, cfg: GloamConfig) {
  const worn = cfg.worn.find(
    (w) => w.slot === fit.slot && w.name === fit.wornName,
  );
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const now = cfg.res[el];
    if (now != null) base[el] = now - (worn ? resOf(worn.mods, el) : 0);
  }
  return { worn, base };
}

export function modRows(
  item: ParsedItem,
  cfg: GloamConfig,
  fit: FitResult,
): ModRow[] {
  const all = scoreMods(item);
  const { base } = wornBy(fit, cfg);
  const score = (mods: ScoredMod[]) =>
    fitOf(mods, cfg.weights, base, cfg.useCaps);
  const whole = score(all);
  let at = 0;
  // scoreMods goes through the same mods in the same order
  return item.newMods
    .filter((m) => !REPLACEABLE.has(m.info.type))
    .flatMap((mod) => {
      const lines = all.slice(at, (at += mod.stats.length));
      const affix =
        mod.info.generation === "prefix" || mod.info.generation === "suffix";
      // both lines of one mod come and go together
      const pull = Math.max(0, ...lines.map((m) => m.demand * m.quality));
      const adds = whole - score(all.filter((m) => !lines.includes(m)));
      return lines.map((line, i): ModRow => {
        const roll = mod.stats[i].roll;
        const { min, max, value } = roll ?? { min: 0, max: 0, value: 0 };
        const wide = Math.abs(max - min) > 0.001;
        return {
          text: line.text,
          side: affix ? mod.info.generation! : mod.info.type,
          tier: line.tier ?? null,
          range: wide
            ? {
                min,
                max,
                at: Math.max(0, Math.min(1, (value - min) / (max - min))),
              }
            : null,
          sell: pull >= SELLS ? "good" : pull >= 0.8 ? "average" : "bad",
          you: !fit.usable
            ? null
            : adds >= 1.5
              ? "good"
              : adds >= 0.5
                ? "average"
                : "bad",
        };
      });
    });
}

/** null when the text doesn't say which mods are prefixes and suffixes */
export function spots(item: ParsedItem) {
  const room =
    item.rarity === ItemRarity.Rare ? 3 : item.rarity === ItemRarity.Magic;
  if (!room) return null;
  const max = Number(room);
  const of = (side: string) =>
    item.newMods.filter((m) => m.info.generation === side).length;
  const p = of("prefix");
  const s = of("suffix");
  if (!(p + s)) return null;
  return {
    prefixes: Math.max(0, max - p),
    suffixes: Math.max(0, max - s),
    max,
    locked: Boolean(item.isCorrupted || item.isMirrored),
  };
}

/** Stat by stat against the piece you wear, the biggest changes for your build first */
export function versusWorn(
  item: ParsedItem,
  cfg: GloamConfig,
  fit: FitResult,
): Array<{ label: string; was: number; now: number }> {
  const { worn } = wornBy(fit, cfg);
  if (!worn) return [];
  const sum = (mods: ScoredMod[]) => {
    const out = new Map<string, number>();
    const add = (k: string, v: number) => out.set(k, (out.get(k) ?? 0) + v);
    for (const m of mods) {
      if (m.els.length) for (const el of m.els) add(`${el}Res`, m.value);
      else if (m.key) add(m.key, m.value);
    }
    return out;
  };
  const name = (k: string) =>
    STAT_LABELS[k === "lightningRes" ? "lightRes" : k] ?? k;
  const a = sum((worn as WornItem).mods);
  const b = sum(scoreMods(item));
  const weigh = (k: string) =>
    (cfg.weights[k === "lightningRes" ? "lightRes" : k] ?? 0) *
    (Math.abs((b.get(k) ?? 0) - (a.get(k) ?? 0)) /
      Math.max(a.get(k) ?? 0, b.get(k) ?? 0, 1));
  return [...new Set([...a.keys(), ...b.keys()])]
    .filter((k) => Math.abs((a.get(k) ?? 0) - (b.get(k) ?? 0)) >= 0.05)
    .sort((x, y) => weigh(y) - weigh(x))
    .map((k) => ({
      label: name(k),
      was: round(a.get(k) ?? 0),
      now: round(b.get(k) ?? 0),
    }));
}
const round = (n: number) => Math.round(n * 10) / 10;

/** An item nobody buys, or that can't be judged, is worth a try with a few orbs first */
export const craftFirst = (
  kind: Verdict["kind"],
  advice: CraftAdvice | null,
): advice is CraftAdvice =>
  (kind === "TRASH" || kind === "CHECK") && advice?.kind === "try";

export const craftWhy = (a: CraftAdvice) => {
  const { steps, chance } = a.plan!;
  const how = steps.length > 1 ? `Start with ${steps[0].use}` : steps[0].use;
  return `${how}, works ${roughly(chance)}`;
};

/** The one short reason on the tag */
export function brief(
  v: Verdict,
  fit: FitResult,
  has: { thin: boolean; searched: boolean; unidentified: boolean },
): string {
  switch (v.kind) {
    case "KEEP": {
      const up = fit.res.filter((r) => r.gain > 0)[0];
      const than = slotWords(fit.slot!);
      return up ? `+${up.gain}% ${up.el}, beats your ${than}` : v.why;
    }
    case "SELL": {
      const why = fit.carrying.slice(0, 2).join(", ") || "Sells";
      return has.thin ? `${why}. Few to compare` : why;
    }
    case "CHECK":
      return has.unidentified
        ? "Identify it first"
        : has.searched
          ? "Nobody sells one like it"
          : "No price for this one";
    default:
      return v.why;
  }
}

export interface WayOut {
  name: string;
  gets: string;
  /** in exalted, null when unknown */
  worth: number | null;
  best: boolean;
}

/** Every way to part with it side by side. Listing costs a stash spot and time. */
export function waysOut(
  list: { ex: number; tag: string } | null,
  others: Disposal[],
  minSellEx: number,
): WayOut[] {
  const rows = [
    {
      name: "List it",
      gets: list?.tag ?? "no price found",
      worth: list?.ex ?? null,
    },
    ...others.map((d) => ({ name: d.action, gets: d.gets, worth: d.worth })),
    { name: "Vendor", gets: "gold", worth: null },
  ];
  const drops = rows.slice(1);
  const top = drops.reduce((a, b) => ((b.worth ?? 0) > (a.worth ?? 0) ? b : a));
  const best =
    list && list.ex >= minSellEx && list.ex > (top.worth ?? 0) ? rows[0] : top;
  return rows.map((r) => ({ ...r, best: r === best }));
}

/** What the rolls add up to, for a buyer */
export function rollLine(rows: ModRow[]): string {
  const own = rows.filter((r) => r.side === "prefix" || r.side === "suffix");
  if (!own.length) return "";
  const n = (k: Rating) => own.filter((r) => r.sell === k).length;
  const parts = (["good", "average", "bad"] as const)
    .filter((k) => n(k))
    .map((k) => `${n(k)} ${k}`);
  return `For a buyer: ${parts.join(", ")}.`;
}

/** Good mods that rolled near the bottom of their tier: a Divine Orb rerolls the numbers */
export const lowRolls = (rows: ModRow[]) =>
  rows.filter((r) => r.sell === "good" && r.range && r.range.at < 0.35);
