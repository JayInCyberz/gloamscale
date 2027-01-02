// The item sheet on the browser page, and the few words of the tag in the game.
// No Vue here, so the rules can be tested alone.
import { besides, perPiece, settled, withRes } from "./gains";
import { inText } from "./suggest";
import { ModifierType } from "@/parser/modifiers";
import { feeds, isCoin } from "./prospero";
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import {
  Element,
  ELEMENTS,
  fitOf,
  forYou,
  FitResult,
  GloamConfig,
  isIts,
  resOf,
  ScoredMod,
  scoreMods,
  slotWords,
  STAT_LABELS,
  Verdict,
  WornItem,
} from "./build";
import { isTablet, readTablet } from "./maps";
import { bulkOf } from "./bulk";
import { mySkills, styleOf, uselessFor } from "./style";
import { CraftAdvice, roughly, SELLS } from "./craft";

export type Rating = "good" | "average" | "bad";

export interface ModRow {
  text: string;
  /** "prefix", "suffix", "implicit"... */
  side: string;
  tier: number | null;
  /** the numbers this tier can roll, and where this one sits, 0 to 1 */
  range: { min: number; max: number; at: number } | null;
  /** null where the app doesn't know what buyers look for */
  sell: Rating | null;
  /** null when you can't wear the item */
  you: Rating | null;
  /** why it does nothing for your character, whatever you wear */
  dead: string | null;
  /** what it does for a skill of yours that no number shows, or "" */
  helps: string;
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

/** Waystones, charms and flasks sell by what they are, not by mods that buyers
 * of gear want, so a rating would call every one of theirs bad */
const UNRATED = new Set<ItemCategory | undefined>([
  ItemCategory.Map,
  ItemCategory.Waystone,
  ItemCategory.Charm,
  ItemCategory.Flask,
  ItemCategory.Relic,
  ItemCategory.SanctumRelic,
]);
const GRADES: Rating[] = ["bad", "average", "good"];

export function modRows(
  item: ParsedItem,
  cfg: GloamConfig,
  fit: FitResult,
): ModRow[] {
  const all = scoreMods(item);
  const style = styleOf(cfg);
  const mine = mySkills(cfg);
  const { base } = wornBy(fit, cfg);
  const score = (mods: ScoredMod[]) =>
    fitOf(forYou(mods, style), cfg.weights, base, cfg.useCaps);
  const whole = score(all);
  const tablet = isTablet(item) ? readTablet(item).lines : null;
  const unrated = UNRATED.has(item.category) || isCoin(item);
  const rate = (ref: string, side: string, pull: number): Rating | null => {
    if (side === "implicit" && (tablet || unrated)) return null;
    if (tablet) {
      const known = tablet.find((x) => x.line.ref === ref);
      // most lines are in no guide, which doesn't make them bad
      return known ? GRADES[known.line.grade] : null;
    }
    if (unrated) return null;
    // it is bought for its name, and the bar shows how well it rolled
    if (item.rarity === ItemRarity.Unique) return null;
    return pull >= SELLS ? "good" : pull >= 0.8 ? "average" : "bad";
  };
  let at = 0;
  // scoreMods goes through the same mods in the same order
  return item.newMods
    .filter((m) => isIts(item, m))
    .flatMap((mod) => {
      const lines = all.slice(at, (at += mod.stats.length));
      const affix =
        mod.info.generation === "prefix" || mod.info.generation === "suffix";
      // both lines of one mod come and go together
      const pull = Math.max(0, ...lines.map((m) => m.demand * m.quality));
      const adds = whole - score(all.filter((m) => !lines.includes(m)));
      return lines.map((line, i): ModRow => {
        const roll = mod.stats[i].roll;
        let { min, max, value } = roll ?? { min: 0, max: 0, value: 0 };
        // "14% reduced" is kept as -14, and would say "-15 to -10" beside it
        if (max <= 0 && !/-\d/.test(line.text))
          [min, max, value] = [0 - max, 0 - min, 0 - value];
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
          sell: rate(mod.stats[i].stat.ref, mod.info.type, pull),
          // what only a unique or a base does has no score, which doesn't make it bad
          you:
            !fit.usable ||
            ((item.rarity === ItemRarity.Unique ||
              mod.info.type === ModifierType.Implicit) &&
              Math.abs(adds) < 0.01)
              ? null
              : adds >= 1.5
                ? "good"
                : adds >= 0.5
                  ? "average"
                  : "bad",
          dead: fit.usable ? uselessFor(line.text, style) : null,
          helps: fit.usable && !isCoin(item) ? feeds(mine, [line.text]) : "",
        };
      });
    });
}

/** null when the text doesn't say which mods are prefixes and suffixes */
export function spots(item: ParsedItem) {
  const room =
    item.rarity === ItemRarity.Rare ? 3 : item.rarity === ItemRarity.Magic;
  if (!room) return null;
  // a rare jewel holds two of each
  const max =
    room === 3 && /^Item Class: Jewels$/m.test(item.rawText) ? 2 : Number(room);
  const of = (side: string) =>
    item.newMods.filter((m) => m.info.generation === side).length;
  // Potent Liquid Contempt makes a place on one side
  const more = (side: string) =>
    item.rawText.includes(`+1 ${side} Modifier allowed`) ? 1 : 0;
  const p = of("prefix");
  const s = of("suffix");
  if (!(p + s)) return null;
  return {
    prefixes: Math.max(0, max + more("Prefix") - p),
    suffixes: Math.max(0, max + more("Suffix") - s),
    max,
    locked: Boolean(item.isCorrupted || item.isMirrored || item.isSanctified),
  };
}

const TOPS = [
  ["armourStat", "armour"],
  ["evasion", "evasion"],
  ["es", "shield"],
] as const;
/** Resistance that grows with what else you wear: with which pieces it counts */
export function growsWith(
  item: ParsedItem,
  cfg: GloamConfig,
  slot: string | null,
): string[] {
  const mods = scoreMods(item);
  const near = cfg.worn.filter(
    (w) => w.slot !== slot && !w.slot.startsWith("Set II "),
  );
  return perPiece(mods).map(({ mod, els, per }) => {
    const on = near.filter((w) => withRes([w.mods], per));
    const n = withRes([...near.map((w) => w.mods), mods], per);
    return `${on.length ? `It counts your ${on.map((w) => inText(w.slot)).join(", ")}` : "It counts no other piece you wear"}: ${n} × ${mod.value}% ${els.join(" and ")} resistance. Every other piece with a ${per} resistance mod adds ${mod.value}% more; a rune is no mod.`;
  });
}

/** Stat by stat against the piece you wear, the biggest changes for your build first */
export function versusWorn(
  item: ParsedItem,
  cfg: GloamConfig,
  fit: FitResult,
): Array<{ label: string; was: number; now: number; dead?: true }> {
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
  const around = besides(cfg.worn, worn.slot);
  const olds = settled((worn as WornItem).mods, around);
  const news = settled(scoreMods(item), around);
  const a = sum(olds);
  const b = sum(news);
  // the number on top of the piece has its percent in it already
  const tops = [worn.text, item.rawText].map((t) => (t ? bulkOf(t) : null));
  if (tops.every(Boolean) && tops.some((t) => Object.values(t!).some(Boolean)))
    for (const [k, top] of TOPS)
      [a, b].forEach((has, i) => has.set(k, tops[i]![top]));
  const style = styleOf(cfg);
  /** all the lines behind it do nothing for the skills you have */
  const dead = (k: string) => {
    const from = [...olds, ...news].filter((m) => m.key === k);
    return from.length > 0 && from.every((m) => uselessFor(m.text, style));
  };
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
      ...(dead(k) && { dead: true as const }),
    }));
}
const round = (n: number) => Math.round(n * 10) / 10;

/** Worth keeping after all: nobody buys it as it is, but a few orbs could change that */
export const craftFirst = (
  kind: Verdict["kind"],
  advice: CraftAdvice | null,
): advice is CraftAdvice =>
  (kind === "SKIP" || kind === "CHECK") && advice?.kind === "try";

export const craftWhy = (a: CraftAdvice) => {
  const { steps, chance } = a.plan!;
  const how = `${steps.length > 1 ? "Start with" : "Use"} ${steps[0].use}`;
  return `Craft on it, works ${roughly(chance)} times. ${how}`;
};

/** The one short reason on the tag */
export function brief(
  v: Verdict,
  fit: FitResult,
  has: {
    /** why anyone buys it white */
    white?: string;
    thin: boolean;
    /** nothing close was up, so weaker ones set the price */
    wide?: boolean;
    priced: boolean;
    searched: boolean;
    unidentified: boolean;
  },
): string {
  switch (v.kind) {
    case "KEEP": {
      const up = fit.res.filter((r) => r.gain > 0)[0];
      const than = slotWords(fit.slot!);
      const lack = fit.lacks?.[0];
      const first = lack
        ? `, once you have ${lack.more} more ${lack.name === "levels" ? (lack.more > 1 ? "levels" : "level") : lack.name}`
        : "";
      return up ? `+${up.gain}% ${up.el}, beats your ${than}${first}` : v.why;
    }
    case "SELL": {
      const why = has.white || fit.carrying.slice(0, 2).join(", ") || "Sells";
      return !has.priced && has.searched
        ? `${why}. None like it, you set the price`
        : has.wide
          ? `${why}. None just like it`
          : has.thin
            ? `${why}. Few to compare`
            : why;
    }
    case "CHECK":
      return has.unidentified ? "Identify it first" : "No price for this one";
    case "SKIP":
      return has.priced
        ? "Sells for less than your minimum"
        : "Too little that buyers want";
    default:
      return v.why;
  }
}

/** What the rolls add up to, for a buyer */
export function rollLine(rows: ModRow[]): string {
  const own = rows.filter((r) => r.side === "prefix" || r.side === "suffix");
  if (!own.some((r) => r.sell)) return "";
  const n = (k: Rating) => own.filter((r) => r.sell === k).length;
  const parts = (["good", "average", "bad"] as const)
    .filter((k) => n(k))
    .map((k) => `${n(k)} ${k}`);
  return `For a buyer: ${parts.join(", ")}.`;
}

/** Good mods that rolled near the bottom of their tier: a Divine Orb rerolls the numbers */
export const lowRolls = (rows: ModRow[]) =>
  rows.filter((r) => r.sell === "good" && r.range && r.range.at < 0.35);
