// How an item suits the character in use.
// The weights are a hand-made rule of thumb, not market data. Prices only ever
// come from live listings or poe.ninja.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { WEAPON } from "@/parser/meta";
import { damageOf } from "./damage";
import { KITS } from "./kit";
import { classNow } from "./profiles";
import { topRoll } from "./tiers";
import {
  Element,
  ELEMENTS,
  GloamConfig,
  RES_CAP,
  ScoredMod,
  slotWords,
  WornItem,
} from "./config";

export * from "./config";

type Demand = number | { w: number; x: number };
// key, label, stat, value of a top roll, general market demand 0-10
const RULES: Array<[string, string, RegExp, number, Demand]> = [
  [
    "meleeLevel",
    "+Melee levels",
    /^#? ?\+?# to Level of all Melee Skills$|^\+?# to Level of all Melee Skills$/,
    5,
    9,
  ],
  ["skillLevel", "+Skill levels", /# to Level of all .*Skills$/, 5, 8],
  [
    "physPct",
    "% physical",
    /^#% increased Physical Damage$/,
    175,
    { w: 9, x: 3 },
  ],
  ["flatPhys", "Flat physical", /^Adds # to # Physical Damage/i, 45, 7],
  ["flatLight", "Flat lightning", /^Adds # to # Lightning Damage/i, 90, 5],
  ["flatFire", "Flat fire", /^Adds # to # Fire Damage/i, 70, 4],
  ["flatCold", "Flat cold", /^Adds # to # Cold Damage/i, 60, 4],
  ["attackSpeed", "Attack speed", /^#% increased Attack Speed$/, 26, 7],
  ["critDamage", "Crit damage", /Critical Damage Bonus/, 38, 6],
  ["critChance", "Crit chance", /Critical Hit Chance/, 5, 6],
  ["darkness", "Eclipse / Darkness", /\b(Darkness|Eclipse)\b/, 30, 4],
  ["moveSpeed", "Movement speed", /^#% increased Movement Speed$/, 35, 9],
  ["life", "Life", /^\+?# to maximum Life$/, 150, 7],
  [
    "es",
    "Energy shield",
    /(maximum Energy Shield|increased Energy Shield|Evasion and Energy Shield)/,
    90,
    6,
  ],
  ["evasion", "Evasion", /Evasion/, 200, 4],
  ["armourStat", "Armour", /\bArmour\b/, 200, 3],
  ["spirit", "Spirit", /^\+?# to Spirit$|increased Spirit/, 60, 8],
  ["int", "Intelligence", /^\+?# to Intelligence$/, 33, 3],
  ["dex", "Dexterity", /^\+?# to Dexterity$/, 33, 3],
  ["str", "Strength", /^\+?# to Strength$/, 33, 2],
  ["allAttr", "All attributes", /^\+?# to all Attributes$/, 24, 4],
  ["rarity", "Item rarity", /Rarity of Items found/, 25, 6],
  ["mana", "Mana", /^\+?# to maximum Mana$/, 160, 2],
  ["spellDmg", "Spell damage", /^#% increased Spell Damage$/, 100, 7],
  ["castSpeed", "Cast speed", /^#% increased Cast Speed$/, 30, 5],
  ["accuracy", "Accuracy", /Accuracy Rating/, 500, 2],
];

export const RES_KEY: Record<Element, string> = {
  cold: "coldRes",
  chaos: "chaosRes",
  lightning: "lightRes",
  fire: "fireRes",
};
export const RES_TOP: Record<Element, number> = {
  cold: 45,
  chaos: 27,
  lightning: 45,
  fire: 45,
};

export const STAT_LABELS: Record<string, string> = {
  coldRes: "Cold res",
  chaosRes: "Chaos res",
  lightRes: "Lightning res",
  fireRes: "Fire res",
  ...Object.fromEntries(RULES.map((r) => [r[0], r[1]])),
};

/** Which resistances a stat gives. "Fire and Chaos" counts for both. */
export function elementsOf(ref: string): Element[] {
  const m = /^\+?#% to (.+?) Resistances?$/.exec(ref);
  if (!m || /maximum/i.test(m[1])) return [];
  if (/^all elemental$/i.test(m[1])) return ["cold", "lightning", "fire"];
  if (/^all$/i.test(m[1])) return [...ELEMENTS];
  const parts = m[1].toLowerCase().split(/ and |, /);
  return parts.every((p) => (ELEMENTS as readonly string[]).includes(p))
    ? (parts as Element[])
    : [];
}

const SLOTS: Partial<Record<ItemCategory, string[]>> = {
  [ItemCategory.Dagger]: [
    "Set I main hand",
    "Set I off hand",
    "Set II main hand",
    "Set II off hand",
  ],
  [ItemCategory.Ring]: ["Left ring", "Right ring"],
  [ItemCategory.Amulet]: ["Amulet"],
  [ItemCategory.Belt]: ["Belt"],
  [ItemCategory.BodyArmour]: ["Body armour"],
  [ItemCategory.Boots]: ["Boots"],
  [ItemCategory.Gloves]: ["Gloves"],
  [ItemCategory.Helmet]: ["Helmet"],
};
const MAIN = ["Set I main hand", "Set II main hand"];
const OFF = ["Set I off hand", "Set II off hand"];
const OFFHAND = /^(Quiver|Focus|Buckler|Shield|Targe|CrestShield)$/;
/** Weapons only count when your class or your gear uses the kind */
export function slotsFor(item: ParsedItem, cfg?: GloamConfig): string[] {
  const { category } = item;
  if (!category) return [];
  const mine = cfg && classNow(cfg);
  const kit = mine ? KITS[mine].weapons : ["Dagger"];
  const used =
    kit.includes(category) || cfg?.worn.some((w) => w.category === category);
  const known = SLOTS[category];
  if (known) return category === ItemCategory.Dagger && !used ? [] : known;
  if (!used) return [];
  if (OFFHAND.test(category)) return OFF;
  // one-handers are only compared with the other hand when you dual wield them
  const dual = cfg?.worn.some(
    (w) => w.category === category && OFF.includes(w.slot),
  );
  return dual ? [...MAIN, ...OFF] : MAIN;
}

/** what a rune or an enchantment put there is not the item's own */
export const REPLACEABLE = new Set([
  ModifierType.Augment,
  ModifierType.AddedAugment,
  ModifierType.Enchant,
  ModifierType.Skill,
]);

export function scoreMods(item: ParsedItem): ScoredMod[] {
  const isWeapon = item.category != null && WEAPON.has(item.category);
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const out: ScoredMod[] = [];
  const written = writtenLines(item.rawText);
  for (const mod of item.newMods) {
    if (REPLACEABLE.has(mod.info.type)) continue;
    mod.stats.forEach((stat, idx) => {
      const ref = stat.stat.ref;
      const value = stat.roll?.value ?? 0;
      const text = lineOf(stat.translation.string, value);
      const shown = written.get(bare(stat.translation.string))?.shift() ?? text;
      out.push(
        scoreLine(itemClass, isWeapon, ref, value, {
          line: text,
          shown,
          tier: mod.info.tier,
          second: idx > 0,
        }),
      );
    });
  }
  return out;
}

/** One stat line on its own, `ref` with # in place of the numbers */
export function scoreLine(
  itemClass: string,
  isWeapon: boolean,
  ref: string,
  value: number,
  as: { line: string; shown: string; tier?: number; second: boolean },
): ScoredMod {
  const els = elementsOf(ref);
  const best = topRoll(itemClass, as.line);
  if (els.length) {
    return {
      text: as.shown,
      els,
      value,
      key: els.length === 1 ? RES_KEY[els[0]] : null,
      quality: clamp(value / (best ?? RES_TOP[els[0]])),
      demand: els.reduce((a, e) => a + (e === "chaos" ? 6 : 4), 0),
      tier: as.tier,
    };
  }
  const rule = RULES.find((r) => r[2].test(ref));
  const raw = rule ? rule[4] : 1;
  let quality = clamp(best ? value / best : rule ? value / rule[3] : 0.3);
  if (as.second && !best) quality *= 0.5; // second half of a hybrid mod
  return {
    text: as.shown,
    els,
    value,
    quality,
    key: rule?.[0] ?? null,
    demand: typeof raw === "object" ? (isWeapon ? raw.w : raw.x) : raw,
    tier: as.tier,
  };
}

const bare = (line: string) => line.replace(/^[+-]/, "").trim();

/** The item's own lines by template, so both numbers of "Adds # to #" can be shown as written */
function writtenLines(rawText: string) {
  const out = new Map<string, string[]>();
  for (const raw of rawText.split(/\r?\n/)) {
    const line = raw
      .replace(/(\d)\([^)]*\d[^)]*\)/g, "$1")
      .replace(/ \([a-z ]+\)$/, "");
    const key = bare(line.replace(/\d+(?:\.\d+)?/g, "#"));
    if (key.includes("#")) out.set(key, [...(out.get(key) ?? []), line]);
  }
  return out;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

function lineOf(template: string, value: number) {
  // two-number stats ("Adds # to #") only carry their average here
  const n = (template.match(/#/g) ?? []).length;
  return n === 1
    ? template.replace("#", String(round1(value)))
    : template.replaceAll("#", String(round1(value)));
}

function labelOf(m: ScoredMod) {
  const label = m.key
    ? STAT_LABELS[m.key]
    : `${m.els.map((e) => e[0].toUpperCase() + e.slice(1)).join(" and ")} res`;
  return m.tier ? `${label} T${m.tier}` : label;
}

export const resOf = (mods: ScoredMod[], el: Element) =>
  mods.reduce((sum, m) => (m.els.includes(el) ? sum + m.value : sum), 0);

/** `base` is the resistance without the item in that slot. Resistance past 75% counts for nothing. */
export function fitOf(
  mods: ScoredMod[],
  weights: Record<string, number>,
  base: Partial<Record<Element, number>>,
  useCaps: boolean,
) {
  const used = {} as Record<Element, number>;
  for (const el of ELEMENTS) {
    const gain = resOf(mods, el);
    const from = base[el];
    used[el] =
      !useCaps || from === undefined || gain <= 0
        ? 1
        : clamp((RES_CAP - from) / gain);
  }
  let total = 0;
  for (const m of mods) {
    if (m.els.length) {
      for (const el of m.els) {
        total +=
          (weights[RES_KEY[el]] ?? 0) * (m.value / RES_TOP[el]) * used[el];
      }
    } else if (m.key) {
      total += (weights[m.key] ?? 0) * m.quality;
    }
  }
  return round1(total);
}

export interface FitResult {
  usable: boolean;
  slot: string | null;
  slots: string[];
  score: number;
  wornScore: number | null;
  wornName: string | null;
  upgrade: boolean;
  res: Array<{ el: Element; now: number; after: number; gain: number }>;
  /** 0-100, how sought-after the mods are in general */
  market: number;
  /** the mods that carry the value, best first */
  carrying: string[];
  dead: number;
}

/** Everything worth keeping about a piece you wear */
export function wornFrom(
  item: ParsedItem,
  slot: string,
  extra: Pick<WornItem, "open"> & { emptySockets?: number } = {},
): WornItem {
  const s = item.augmentSockets;
  return {
    slot,
    name: nameOf(item),
    mods: scoreMods(item),
    base: item.info.name,
    category: item.category,
    rarity: item.rarity,
    quality: item.quality ?? 0,
    corrupted: Boolean(item.isCorrupted),
    damage: damageOf(item),
    runes: runeRes(item),
    sockets: s && {
      empty: Math.max(
        0,
        extra.emptySockets ??
          s.current - s.augments.filter((a) => a?.existing).length,
      ),
      current: s.current,
      max: s.normal,
    },
    open: extra.open ?? openAffixes(item),
  };
}

/** What the runes in it add to your resistances */
export function runeRes(item: ParsedItem): WornItem["runes"] {
  const out: NonNullable<WornItem["runes"]> = {};
  for (const mod of item.newMods) {
    if (
      mod.info.type !== ModifierType.Augment &&
      mod.info.type !== ModifierType.AddedAugment
    )
      continue;
    for (const stat of mod.stats) {
      for (const el of elementsOf(stat.stat.ref)) {
        out[el] = (out[el] ?? 0) + (stat.roll?.value ?? 0);
      }
    }
  }
  return out;
}

export function nameOf(item: ParsedItem) {
  if (item.rarity !== ItemRarity.Rare) return item.info.name;
  return /^Rarity: .+\n(.+)$/m.exec(item.rawText)?.[1].trim() ?? item.info.name;
}

/** Only the game's advanced copy names every prefix and suffix */
export function openAffixes(item: ParsedItem): WornItem["open"] {
  if (item.rarity !== ItemRarity.Rare || item.isCorrupted) return undefined;
  const count = (side: string) =>
    item.newMods.filter((m) => m.info.generation === side).length;
  const p = count("prefix");
  const s = count("suffix");
  if (!(p + s)) return undefined;
  return { prefixes: Math.max(0, 3 - p), suffixes: Math.max(0, 3 - s) };
}

/** `slot`: compare with the piece in this slot instead of your weakest one */
export function evaluateFit(
  item: ParsedItem,
  cfg: GloamConfig,
  slot?: string,
): FitResult {
  const mods = scoreMods(item);
  const slots = slot ? [slot] : slotsFor(item, cfg);
  const usable = slots.length > 0 && !item.isUnidentified;
  const without = (worn?: ScoredMod[]) => {
    const base: Partial<Record<Element, number>> = {};
    for (const el of ELEMENTS) {
      const now = cfg.res[el];
      if (now != null) base[el] = now - (worn ? resOf(worn, el) : 0);
    }
    return base;
  };
  const worn = cfg.worn
    .filter((w) => slots.includes(w.slot))
    .map((w) => ({
      ...w,
      fit: fitOf(w.mods, cfg.weights, without(w.mods), cfg.useCaps),
    }))
    .sort((a, b) => a.fit - b.fit);
  // an empty slot is the first candidate, but only once some gear is saved
  const empty = slots.find((s) => !worn.some((w) => w.slot === s));
  const weakest = worn[0];
  const score = fitOf(mods, cfg.weights, without(weakest?.mods), cfg.useCaps);
  const res = !usable
    ? []
    : ELEMENTS.flatMap((el) => {
        const now = cfg.res[el];
        if (now == null) return [];
        const gain = Math.round(
          resOf(mods, el) - (weakest ? resOf(weakest.mods, el) : 0),
        );
        return gain ? [{ el, now, after: now + gain, gain }] : [];
      });
  const ranked = [...mods].sort(
    (a, b) => b.demand * b.quality - a.demand * a.quality,
  );
  return {
    usable,
    slots,
    slot: weakest?.slot ?? empty ?? null,
    score,
    wornScore: weakest?.fit ?? null,
    wornName: weakest?.name ?? null,
    upgrade:
      usable &&
      (weakest
        ? score > weakest.fit * 1.1 && score > weakest.fit + 0.5
        : score >= 6),
    res,
    market: Math.min(
      100,
      Math.round(
        (100 * mods.reduce((a, m) => a + m.demand * m.quality, 0)) / 26,
      ),
    ),
    carrying: ranked
      .filter((m) => m.demand * m.quality >= 2.5)
      .slice(0, 3)
      .map(labelOf),
    dead: mods.filter((m) => m.demand * m.quality < 0.8).length,
  };
}

export interface Listing {
  /** in exalted */
  ex: number;
  seller: string;
  /** hours since it was put up, when known */
  age?: number;
}

export interface PriceInfo {
  /** all in exalted */
  low: number;
  mid: number;
  count: number;
  source: "listings" | "poe.ninja";
  /** put it up at this to sell within a day or so */
  list: number;
  /** put it up at this to sell now */
  quick: number;
  trust: "good" | "fair" | "thin";
  /** very cheap listings left out as likely bait or mistakes */
  skipped: number;
  notes: string[];
}

export type VerdictKind =
  "BUY" | "FLIP" | "KEEP" | "SELL" | "CRAFT" | "TRASH" | "PASS" | "CHECK";
export interface Verdict {
  kind: VerdictKind;
  why: string;
  provisional: boolean;
}

export const median = (sorted: number[]) => {
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
};

const STALE_HOURS = 72;

/**
 * A price that should sell, from what others ask for similar items.
 * Asking prices are not sales: a cheap listing that sat for days shows the price
 * is too high, and one lone listing far under the rest is often bait.
 */
export function priceFromListings(
  listings: Listing[],
  /** how many of the item's own mods the search asked for; null when it does not matter */
  modsMatched: number | null = null,
): PriceInfo | null {
  const bySeller = new Map<string, Listing>();
  for (const l of listings) {
    const had = bySeller.get(l.seller);
    if (l.ex > 0 && (!had || l.ex < had.ex)) bySeller.set(l.seller, l);
  }
  const s = [...bySeller.values()].sort((a, b) => a.ex - b.ex);
  if (!s.length) return null;
  let skipped = 0;
  while (
    skipped < 3 &&
    s.length >= 5 &&
    s[0].ex < 0.45 * median(s.slice(1, 6).map((l) => l.ex))
  ) {
    s.shift();
    skipped += 1;
  }
  const near = s.slice(0, 8);
  const low = near[0].ex;
  const mid = median(near.map((l) => l.ex));

  const spread = near[Math.min(4, near.length - 1)].ex / low;
  // Many sellers close together: be among the cheapest three. Few or uneven ones:
  // the cheapest may just be underpriced, so start nearer the middle.
  const third = near[Math.min(2, near.length - 1)].ex;
  let list =
    near.length >= 5 && spread <= 2
      ? Math.min(third, low * 1.25)
      : Math.min(mid, third, low * 2);
  let quick = low * 0.9;
  const notes: string[] = [];
  const ages = near.slice(0, 3).flatMap((l) => (l.age == null ? [] : [l.age]));
  const stale =
    ages.length > 0 && median([...ages].sort((a, b) => a - b)) >= STALE_HOURS;
  if (stale) {
    list = low * 0.9;
    quick = low * 0.75;
    notes.push("The cheapest ones have sat for days, so this goes under them.");
  }
  if (skipped) {
    notes.push(
      `Left out ${skipped} listing${skipped > 1 ? "s" : ""} far under the rest, often bait.`,
    );
  }
  let trust: PriceInfo["trust"] =
    near.length >= 8 && spread <= 2
      ? "good"
      : near.length >= 4 && spread <= 4
        ? "fair"
        : "thin";
  if (near.length < 4) {
    notes.push(
      `Only ${near.length} seller${near.length > 1 ? "s" : ""} to compare with. Start here and drop it by a tenth each day it sits.`,
    );
  } else if (spread > 4) {
    notes.push(
      "Asking prices are far apart. Start here and drop it by a tenth each day it sits.",
    );
  }
  if (modsMatched != null && modsMatched < 2) {
    trust = "thin";
    notes.push(
      modsMatched
        ? "The search matched only one of its mods. Tick the best two or three and search again."
        : "The search matched none of its mods. Tick the best two or three and search again.",
    );
  }
  return {
    low,
    mid,
    count: near.length,
    source: "listings",
    list,
    quick,
    trust,
    skipped,
    notes,
  };
}

/** A poe.ninja average, for things that are all alike */
export const priceFromAverage = (ex: number): PriceInfo => ({
  low: ex,
  mid: ex,
  count: 1,
  source: "poe.ninja",
  list: ex,
  quick: ex * 0.9,
  trust: "fair",
  skipped: 0,
  notes: ["An average, not live listings. Press Search to check it."],
});

/** What one chaos and one divine are worth in exalted right now */
export interface Rates {
  chaos: number | null;
  divine: number | null;
}
type Coin = "exalted" | "chaos" | "divine";

/** Currencies worth more than an exalted, dearest first */
const steps = (rates: Rates) =>
  (["divine", "chaos"] as const)
    .flatMap((coin) => {
      const each = rates[coin];
      return each && each > 1.5 ? [{ coin, each }] : [];
    })
    .sort((a, b) => b.each - a.each);

/**
 * The game only takes whole numbers. So: the dearest currency that hits the price
 * within 5% in whole coins. From five coins up, rounding costs little enough anyway.
 */
export function toListPrice(
  ex: number,
  rates: Rates,
): { amount: number; currency: Coin } {
  for (const { coin, each } of steps(rates)) {
    const exact = ex / each;
    const whole = Math.round(exact);
    if (whole < (coin === "divine" ? 1 : 3)) continue;
    if (whole >= 5 || Math.abs(exact - whole) / exact <= 0.05) {
      return { amount: whole, currency: coin };
    }
  }
  return { amount: Math.max(1, Math.round(ex)), currency: "exalted" };
}

/** The currency to read a price in: divine from about one, chaos from five */
export function readIn(ex: number, rates: Rates): { coin: Coin; each: number } {
  return (
    steps(rates).find(
      ({ coin, each }) => ex / each >= (coin === "divine" ? 0.95 : 5),
    ) ?? { coin: "exalted", each: 1 }
  );
}

/** ask: the price tag on the item, in exalted, when it is someone's listing */
export function verdict(
  item: ParsedItem,
  fit: FitResult,
  price: PriceInfo | null,
  ask: number | null,
  minSellEx: number,
): Verdict {
  const say = (
    kind: VerdictKind,
    why: string,
    provisional = !price || price.trust === "thin",
  ): Verdict => ({ kind, why, provisional });
  if (item.isUnidentified && !price) return say("CHECK", "Identify it first.");
  if (price && ask != null) {
    const under = Math.round(100 - (100 * ask) / price.mid);
    if (ask <= price.mid * 0.7) {
      return say(
        fit.upgrade ? "BUY" : "FLIP",
        `Asking ${under}% under similar listings.`,
      );
    }
    if (ask <= price.mid * 1.1 && fit.upgrade) {
      return say("BUY", "Fair price and it fits your build.");
    }
    return say(
      "PASS",
      ask > price.mid * 1.1
        ? "Asking more than similar listings."
        : "Fair price, but no flip margin and no upgrade.",
    );
  }
  // beating a piece you saved is a fact; beating an unknown one is not
  if (fit.upgrade && fit.wornScore != null && ask == null) {
    return say(
      "KEEP",
      `Better than your ${slotWords(fit.slot!)} (${fit.wornName}).`,
    );
  }
  const forMaps =
    item.category === ItemCategory.Tablet || item.category === ItemCategory.Map;
  if (forMaps && !price) {
    return say("CHECK", "Press Search to see what it sells for.");
  }
  if (forMaps && price!.list < minSellEx) {
    return say("CHECK", "Too cheap to list. Use it yourself.");
  }
  if (price) {
    return price.list >= minSellEx
      ? say("SELL", "Worth putting on the market.")
      : say("TRASH", "Below your minimum sell price.");
  }
  if (item.rarity !== ItemRarity.Rare && item.rarity !== ItemRarity.Magic) {
    return say("CHECK", "No price yet. Press Search.");
  }
  if (fit.market >= 40)
    return say("SELL", "In-demand mods. Press Search for a price to list at.");
  if (fit.market < 22 && !fit.upgrade)
    return say("TRASH", "Few in-demand mods. No listings checked.");
  return say("CHECK", "Middling mods. Press Search to settle it.");
}

export interface Disposal {
  action: "Disenchant" | "Salvage" | "Sell to a vendor";
  gets: string;
  /** in exalted, when prices are loaded */
  worth: number | null;
}

const GOLD: Disposal = {
  action: "Sell to a vendor",
  gets: "gold",
  worth: null,
};

/**
 * Every way to get rid of an item without a buyer. Ten shards make one orb.
 * `orbEx` gives an orb's price in exalted, or null when it is not known.
 */
export function disposals(
  item: ParsedItem,
  orbEx: (name: string) => number | null,
): Disposal[] {
  const options: Disposal[] = [];
  const shards = (
    action: Disposal["action"],
    n: number,
    shard: string,
    orb: string,
  ) => {
    const ex = orbEx(orb);
    options.push({
      action,
      gets: `${n} ${shard}${n > 1 ? "s" : ""}`,
      worth: ex == null ? null : (n * ex) / 10,
    });
  };
  if (item.rarity === ItemRarity.Rare) {
    const affixes = item.newMods.filter((m) =>
      ["prefix", "suffix"].includes(m.info.generation ?? ""),
    ).length;
    shards("Disenchant", affixes >= 6 ? 2 : 1, "Regal Shard", "Regal Orb");
  } else if (item.rarity === ItemRarity.Magic) {
    shards("Disenchant", 1, "Transmutation Shard", "Orb of Transmutation");
  } else if (item.rarity === ItemRarity.Unique) {
    shards("Disenchant", 1, "Chance Shard", "Orb of Chance");
  }
  const sockets = item.augmentSockets?.current ?? 0;
  if (sockets) {
    shards("Salvage", sockets, "Artificer's Shard", "Artificer's Orb");
  } else if (item.quality && item.augmentSockets) {
    options.push({
      action: "Salvage",
      gets: "quality currency",
      worth: null,
    });
  }
  return options;
}

/** What to do with an item nobody will buy */
export function disposal(
  item: ParsedItem,
  orbEx: (name: string) => number | null,
): Disposal {
  // without prices the first one stands
  return disposals(item, orbEx).reduce(
    (a, b) => (a === GOLD || (b.worth ?? 0) > (a.worth ?? 0) ? b : a),
    GOLD,
  );
}
