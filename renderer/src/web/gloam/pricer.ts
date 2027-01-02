// What an item is compared with. The trade site is asked for items that share
// the mods buyers pay for, put up in the past day. Each listing then gets a
// mark for how close it is to yours, so a near copy counts more than a cousin.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { ARMOUR, WEAPON } from "@/parser/meta";
import { AppConfig } from "@/web/Config";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { createPresets } from "@/web/price-check/filters/create-presets";
import {
  FilterPreset,
  FilterTag,
  StatFilter,
} from "@/web/price-check/filters/interfaces";
import {
  createTradeRequest,
  PricingResult,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { Pause, RATE_LIMIT_RULES } from "@/web/price-check/trade/common";
import { RateLimiter } from "@/web/price-check/trade/RateLimiter";
import { soldByMods } from "./askable";
import { whiteAsks, WhiteBase, whiteBase, whiteBasis } from "./bases";
import { CLOSE, isNear, scoreLine, scoreMods } from "./build";
import { readListing } from "./shop";
import { tierStart } from "./tiers";

type TradeRequest = ReturnType<typeof createTradeRequest>;

/** nothing older than this counts */
export const DAY = "1day";

export interface Trait {
  id: string;
  label: string;
  value: number;
  /** how much a buyer cares, 0 to about 10 */
  pull: number;
  filter: StatFilter;
  /** where its tier starts, for a line that is one mod */
  tier?: number;
}
export interface Likeness {
  /** 0 to 1: how much of what makes yours worth something it has too */
  like: number;
  /** at least as good in everything that counts */
  asGood: boolean;
  /** how much more there is on it than on yours, in the points of the traits */
  more: number;
  /**
   * 0 to 1: how much of what its search found was looked at. The site gives the
   * cheapest first, so of 5,000 hits only the bargain bin is ever seen.
   */
  reach?: number;
}

const CASTER = new Set([
  ItemCategory.Wand,
  ItemCategory.Staff,
  ItemCategory.Sceptre,
  ItemCategory.Focus,
]);
export const PROPERTY: Record<string, [string, number]> = {
  "item.total_dps": ["DPS", 8],
  "item.physical_dps": ["Physical DPS", 8],
  "item.elemental_dps": ["Elemental DPS", 8],
  "item.armour": ["Armour", 4],
  "item.evasion_rating": ["Evasion", 4],
  "item.energy_shield": ["Energy shield", 5],
  "item.spirit": ["Spirit", 7],
  // what a waystone does for the loot
  "item.map_item_rarity": ["Item rarity", 4],
  "item.map_pack_size": ["Pack size", 4],
  "item.map_rare_monsters": ["Rare monsters", 4],
  "item.map_magic_monsters": ["Monster effectiveness", 3],
  "item.map_drop_chance": ["Waystone drop chance", 3],
};
/** Rule of thumb: a trait under this says little about the price */
const COUNTS = 2.2;
const SAYS_LITTLE = 1.2;
const MOST = 6;
/** Damage and defences: prices fall faster than the number does */
const STEEP = 1.5;

export function presetOf(item: ParsedItem, league: string): FilterPreset {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  const all = createPresets(item, {
    league,
    collapseListings: w.collapseListings,
    activateStockFilter: w.activateStockFilter,
    searchStatRange: w.searchStatRange,
    useEn: AppConfig().preferredTradeSite === "www",
    currency: w.defaultCurrency,
    listingType: w.listingType,
    defaultAllSelected: w.defaultAllSelected,
  });
  return all.presets.find((p) => p.id === all.active)!;
}

const plain = (text: string) =>
  text
    .replace(/ ?total to /, " to ")
    .replace(/ ?total maximum /, " to maximum ")
    .replace(/ ?total /, " to ")
    .replace(/(Elemental) Resistance$/, "all Elemental Resistances");

function pullOf(f: StatFilter, item: ParsedItem, itemClass: string): number {
  const v = f.roll?.value;
  if (v == null || v <= 0) return 0;
  const isWeapon = item.category != null && WEAPON.has(item.category);
  if (f.tag === FilterTag.Property) {
    if (f.tradeId[0] === "item.crit") {
      const crit = scoreMods(item).find((m) => m.key === "critChance");
      return isWeapon && crit ? crit.demand * crit.quality : 0;
    }
    const known = PROPERTY[f.tradeId[0]];
    if (!known) return 0;
    const damage = known[0].endsWith("DPS");
    return damage && CASTER.has(item.category!) ? 0 : known[1];
  }
  if (
    f.tag !== FilterTag.Pseudo &&
    f.tag !== FilterTag.Explicit &&
    f.tag !== FilterTag.Crafted &&
    f.tag !== FilterTag.Fractured &&
    f.tag !== FilterTag.Desecrated
  )
    return 0;
  const ref = plain(f.statRef);
  // the total of all three: worth as much as single ones that add up to it
  if (/all Elemental Resistances$/.test(ref)) return Math.min(10, (4 * v) / 45);
  const line = ref.replace(/#/g, String(v));
  const m = scoreLine(itemClass, isWeapon, ref, v, {
    line: line.replace(/^(?=\d+ to )/, "+"),
    shown: line,
    second: false,
  });
  return m.demand * m.quality;
}

const label = (f: StatFilter) => {
  const known = PROPERTY[f.tradeId[0]];
  if (known) return `${known[0]} ${Math.round(f.roll!.value)}`;
  if (f.tradeId[0] === "item.crit") return `${f.roll!.value}% crit chance`;
  const ref = plain(f.statRef).replace(
    /^#?(%?) ?to /,
    (_, p: string) => `#${p} to `,
  );
  const n = String(Math.round(f.roll!.value * 10) / 10);
  // "Adds 1 to 40" only carries its average here
  return ref
    .replace(
      /^#% to all Elemental Resistances$/,
      "#% elemental resistance in all",
    )
    .replace(/^Adds # to # /, "about # ")
    .replace(/# to #/, "about #")
    .replace(/#/g, n);
};

/** Rule of thumb: the suffix of a coin is the rare half, the prefix is a number */
const SUFFIX = 6;
const PREFIX = 3;
/** Every mod counts, also one without a number: it is there or it isn't */
function modTraits(item: ParsedItem, stats: StatFilter[]): Trait[] {
  // a plain copy doesn't say which is which, but the prefix stands first
  const told = item.newMods.some((m) => m.info.generation === "suffix");
  const last = item.newMods.length > 1 ? item.newMods.at(-1) : undefined;
  const sides = new Map(
    item.newMods.flatMap((m) =>
      m.stats.map((s) => [
        s.stat.ref,
        {
          suffix: told ? m.info.generation === "suffix" : m === last,
          lines: m.stats.length,
        },
      ]),
    ),
  );
  return stats
    .flatMap((f): Trait[] => {
      const from = sides.get(f.statRef);
      if (!from || f.tag !== FilterTag.Explicit || !f.tradeId.length) return [];
      return [
        {
          id: f.tradeId[0],
          label: f.roll ? label(f) : f.statRef,
          value: f.roll?.value || 1,
          pull: (from.suffix ? SUFFIX : PREFIX) / from.lines,
          filter: f,
        },
      ];
    })
    .sort((a, b) => b.pull - a.pull);
}

/** What a buyer of this item pays for, best first. Runes and enchants are not counted. */
export function traitsOf(item: ParsedItem, stats: StatFilter[]): Trait[] {
  if (soldByMods(item)) return modTraits(item, stats);
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const unique = item.rarity === ItemRarity.Unique;
  const value = (id: string) =>
    stats.find((f) => f.tradeId[0] === id)?.roll?.value ?? 0;
  // one line for damage, the kind it mostly is
  const total = value("item.total_dps");
  const phys = value("item.physical_dps");
  const dps =
    !total || phys >= total * 0.7 ? "item.physical_dps" : "item.total_dps";
  const out: Trait[] = [];
  for (const f of stats) {
    const id = f.tradeId[0];
    const isDps = id.endsWith("_dps");
    if (isDps ? id !== dps : f.hidden) continue;
    if (!f.roll || f.roll.isNegated || f.not) continue;
    const pull = unique
      ? f.tag === FilterTag.Explicit || f.tag === FilterTag.Property
        ? 3
        : 0
      : pullOf(f, item, itemClass);
    if (pull < SAYS_LITTLE) continue;
    const tier =
      f.tag === FilterTag.Property
        ? null
        : tierStart(
            itemClass,
            plain(f.statRef).replace(/^[+-]/, ""),
            f.roll.value,
          );
    out.push({
      id,
      label: label(f),
      value: f.roll.value,
      pull,
      filter: f,
      ...(tier != null && { tier }),
    });
  }
  // middling mods matter when there is little else
  return out
    .sort((a, b) => b.pull - a.pull)
    .filter((t, i) => t.pull >= COUNTS || i < 4)
    .slice(0, MOST);
}

/**
 * Mods that are in the item's own damage or defence numbers already. Counted
 * there, not a second time as a line.
 */
const IN_WEAPON =
  /^(#% increased (Physical Damage|Attack Speed)|Adds # to # \w+ Damage|#%? ?(to|increased) Critical Hit Chance)$/;
const IN_ARMOUR =
  /^(#% increased|# to( maximum)?) (Armour|Evasion|Energy Shield)\b/;
export const inHeader = (statRef: string, item: ParsedItem) => {
  if (item.category == null) return false;
  const ref = plain(statRef);
  return WEAPON.has(item.category)
    ? !CASTER.has(item.category) && IN_WEAPON.test(ref)
    : ARMOUR.has(item.category) && IN_ARMOUR.test(ref);
};

/** Everything an item has, by the same names, and how much a buyer cares in all */
function wholeOf(item: ParsedItem, stats: StatFilter[]) {
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const has = new Map<string, number>();
  let points = 0;
  for (const f of stats) {
    if (has.has(f.tradeId[0])) continue;
    has.set(f.tradeId[0], f.roll?.value || 1);
    if (!f.roll) continue;
    if (
      !f.hidden &&
      f.tag !== FilterTag.Property &&
      !inHeader(f.statRef, item)
    ) {
      points += pullOf(f, item, itemClass);
    }
  }
  return { has, points };
}

/** Somebody's listing: what it has, by the names the site uses */
export function theirs(l: PricingResult, category: ItemCategory | undefined) {
  const read = readListing(l, true);
  if (!read || read.item.category !== category) return null;
  const { has, points } = wholeOf(read.item, presetOf(read.item, "").stats);
  // the site's own numbers, with quality and runes, as in the search
  for (const p of l.displayItem?.nameBlock ?? []) {
    const n = Number(p.value);
    if (n) has.set(p.text, n);
  }
  return { item: read.item, has, points };
}

export function compareAll(
  item: ParsedItem,
  preset: FilterPreset,
  traits: Trait[],
  listings: PricingResult[],
  /** the search asked for far less than yours has */
  wide = false,
): Map<string, Likeness> {
  const mine = wholeOf(item, preset.stats).points;
  const out = new Map<string, Likeness>();
  // the search itself asked for these numbers, and only they count
  if (item.category === ItemCategory.Map) {
    const like = wide ? 0.5 : 1;
    for (const l of listings) out.set(l.id, { like, asGood: !wide, more: 0 });
    return out;
  }
  const byMods = soldByMods(item);
  for (const l of listings) {
    try {
      const read = theirs(l, item.category);
      if (!read) continue;
      const { has, points } = read;
      if (byMods) {
        // what buyers want on gear says nothing about the rest of it
        out.set(l.id, { ...likeness(traits, has), more: 0 });
        continue;
      }
      // damage and defences count by how far they are from yours
      const header = traits
        .filter((t) => t.filter.tag === FilterTag.Property)
        .reduce(
          (a, t) =>
            a +
            t.pull *
              STEEP *
              Math.log(
                Math.min(2, Math.max(0.4, (has.get(t.id) ?? 0) / t.value)),
              ),
          0,
        );
      const more = traits.length ? points - mine + header : 0;
      const { like, asGood } = likeness(traits, has);
      out.set(l.id, { like, asGood: asGood && more > -1, more });
    } catch (e) {
      console.warn("[Pricer] Listing not read", e);
    }
  }
  return out;
}

/**
 * For a search that was set by hand: the cheapest page and every one of them
 * weaker is the bargain bin too, however many there were in all.
 */
export function asBin(likes: Map<string, Likeness>): Map<string, Likeness> {
  const all = [...likes];
  if (all.length < 8 || all.some(([, l]) => isNear(l) || l.more > 0))
    return likes;
  return new Map(all.map(([id, l]) => [id, { ...l, reach: 0 }]));
}

export function likeness(traits: Trait[], has: Map<string, number>) {
  let got = 0;
  let all = 0;
  let asGood = true;
  for (const t of traits) {
    const share = Math.max(0, (has.get(t.id) ?? 0) / t.value);
    got += t.pull * Math.min(1, share);
    all += t.pull;
    if (share < 0.93) asGood = false;
  }
  return all ? { like: got / all, asGood } : { like: 1, asGood: true };
}

/**
 * `share`: how much of each number is asked for. The site's limit has room for
 * one trait and the kind of item, two and the exact base, or three and nothing
 * else. States such as corrupted are then checked on the listings.
 */
export function requestFor(
  item: ParsedItem,
  preset: FilterPreset,
  traits: Trait[],
  share: number,
  among: Among = "kind",
  /** the same tier will do, where that is known */
  tiers = false,
): TradeRequest {
  const filters = {
    ...preset.filters,
    trade: { ...preset.filters.trade, listed: DAY },
  };
  if (!traits.length) return createTradeRequest(filters, preset.stats, item);
  // extra sockets and quality are worth a little, not one of the few places
  delete filters.augmentSockets;
  delete filters.quality;
  // a coin always comes corrupted, and no crafter buys any of these
  if (soldByMods(item)) {
    delete filters.corrupted;
    delete filters.rarity;
    delete filters.itemLevel;
  }
  if (filters.searchRelaxed && filters.searchExact.baseType) {
    if (among === "base") {
      filters.searchRelaxed = { ...filters.searchRelaxed, disabled: true };
    }
    // of the wrong kind is sorted out by reading what comes back
    if (among === "all") filters.searchRelaxed = { disabled: false };
  }
  const floor = (v: number) => {
    const n = v * share;
    return n >= 10 ? Math.floor(n) : Math.floor(n * 10) / 10;
  };
  const least = (t: Trait) => (tiers && t.tier) || floor(t.value);
  const asked = (t: Trait): StatFilter => ({
    ...t.filter,
    disabled: false,
    hidden: undefined,
    // one without a number, or with less than none, only has to be there
    roll:
      t.filter.roll && t.value > 0
        ? { ...t.filter.roll, min: least(t), max: undefined }
        : undefined,
  });
  const keep = preset.stats.filter(
    (f) =>
      !f.disabled &&
      (f.tag === FilterTag.Variant || f.not) &&
      !traits.some((t) => t.filter === f),
  );
  return createTradeRequest(filters, [...keep, ...traits.map(asked)], item);
}

/** The same base, white, on the terms buyers of bases go by */
export function whiteRequest(
  item: ParsedItem,
  preset: FilterPreset,
  ask: { quality: number; sockets: number; level: number },
): TradeRequest {
  const { searchRelaxed: _, ...rest } = preset.filters;
  const least = (value: number) =>
    value ? { value, disabled: false } : undefined;
  return createTradeRequest(
    {
      ...rest,
      rarity: { value: "normal", disabled: false },
      itemLevel: least(ask.level),
      quality: least(ask.quality),
      augmentSockets: least(ask.sockets),
      requires: undefined,
      trade: { ...rest.trade, listed: DAY },
    },
    [],
    item,
  );
}

export interface Comparison {
  listings: PricingResult[];
  likes: Map<string, Likeness>;
  /** put up in the past day, by the widest search */
  total: number;
  basis: string[];
  /** the site wanted a break before the last search */
  cut: boolean;
  wide?: Wide;
  /** how many of the past day have its best mods as good or nearly */
  peers?: { count: number; of: string[] };
}

/**
 * Nothing close was up in the past day, so the search went wider. mods: weaker
 * ones of the past day. week: only older ones, to look at but not to price by.
 */
export type Wide = "mods" | "week";

/** the same base, the same kind of item, or anything */
type Among = "base" | "kind" | "all";
export interface Ask {
  traits: Trait[];
  share: number;
  among: Among;
  /** ask for the same tiers instead of a share of the number */
  tiers?: boolean;
}
const SPEED = /^#% increased Movement Speed$/;
/** the lines of its best mod, and those of the others */
const halves = (traits: Trait[]) =>
  [
    traits.filter((t) => t.pull === traits[0]?.pull),
    traits.filter((t) => t.pull !== traits[0]?.pull),
  ] as const;

/**
 * No single search has room for all that counts, so each asks for something
 * else, and the listings are compared on everything afterwards. This order did
 * best on made-up markets with common and with rare bases (pricer.test.ts).
 */
export function asksFor(
  traits: Trait[],
  category?: ItemCategory,
  byMods = false,
): Ask[] {
  const ask = (t: Trait[], share: number, among: Among): Ask[] =>
    t.length ? [{ traits: t, share, among }] : [];
  if (!traits.length) return [{ traits, share: 1, among: "kind" }];
  // the same two mods, then the rare one alone, then the other
  if (byMods) {
    const [best, rest] = halves(traits);
    return [
      ...ask(traits, 0.85, "base"),
      ...(rest.length ? ask(best, 0.8, "base") : []),
      ...ask(rest, 0.8, "base"),
    ];
  }
  const own = traits.filter((t) => t.filter.tag === FilterTag.Property);
  const mods = traits.filter((t) => t.filter.tag !== FilterTag.Property);
  // the tier is in the name of the base
  if (category === ItemCategory.Map) {
    return [
      ...ask(traits.slice(0, 4), 0.85, "base"),
      ...ask(traits.slice(0, 2), 0.72, "base"),
      ...ask(traits.slice(0, 1), 0.6, "base"),
    ];
  }
  if (own.some((t) => t.id.endsWith("_dps"))) {
    return [
      ...ask(own.slice(0, 3), 0.8, "base"),
      ...(mods.length > 1 ? ask(mods.slice(0, 2), 0.75, "base") : []),
      // the kind leaves the base open, so ask for more to skip the junk
      ...ask(own.slice(0, 1), 1.1, "kind"),
      ...ask(mods.slice(0, 1), 0.93, "kind"),
    ];
  }
  if (mods.length < 2) {
    return [
      ...ask(own.slice(0, 2), 0.85, "kind"),
      ...ask(mods, 0.85, "kind"),
      ...ask(own.slice(0, 2), 0.72, "base"),
      ...ask(mods, 0.72, "base"),
    ];
  }
  const same = ask(mods.slice(0, 2), 0.75, "base");
  const three = ask(mods.slice(0, 3), 0.75, "all");
  // only boots have movement speed, so nothing of another kind comes back
  const boots = mods
    .slice(0, 3)
    .some((t) => SPEED.test(plain(t.filter.statRef)));
  return [
    ...(boots ? [...three, ...same] : [...same, ...three]),
    ...ask(mods.slice(0, 1), 0.93, "kind"),
    ...(own.length
      ? ask(own.slice(0, 2), 0.85, "kind")
      : ask(mods.slice(1, 2), 0.93, "kind")),
  ];
}

/**
 * Asks for what is nearly as good first. With thousands on sale, a search for
 * anything weaker only ever shows the cheapest of them, which say nothing about
 * a good one.
 */
export function tightAsks(traits: Trait[]): Ask[] {
  const own = traits.filter((t) => t.filter.tag === FilterTag.Property);
  const mods = traits.filter((t) => t.filter.tag !== FilterTag.Property);
  const dps = own.filter((t) => t.id.endsWith("_dps"));
  if (dps.length) {
    const base = { traits: own.slice(0, 3), among: "base" } as const;
    if (!mods.length) return [{ ...base, share: 0.9 }];
    return [
      { traits: [dps[0], mods[0]], share: 0.9, among: "all" },
      ...(mods[1]
        ? [{ traits: mods.slice(0, 2), share: 0.93, among: "base" } as const]
        : []),
      { ...base, share: 0.93 },
    ];
  }
  if (mods.length < 2) {
    // one number of its own and one mod, such as an armour with life
    return own.length && mods.length
      ? [{ traits: [own[0], mods[0]], share: 0.9, among: "all", tiers: true }]
      : [];
  }
  const sets =
    mods.length < 3
      ? [[0, 1]]
      : mods.length < 4
        ? [[0, 1, 2]]
        : [
            [0, 1, 2],
            [0, 1, 3],
            [1, 2, 3],
          ];
  return sets.map((set, i) => ({
    traits: set.map((n) => mods[n]),
    share: i ? 0.93 : 0.88,
    among: set.length < 3 ? "base" : "all",
    tiers: true,
  }));
}

/** From somewhat weaker ones to anything of the past week. In person counts too. */
export function wideAsks(
  traits: Trait[],
  category?: ItemCategory,
  byMods = false,
): Array<Ask & { listed: string }> {
  if (byMods) {
    const [best] = halves(traits);
    return [DAY, "1week"].map((listed) => ({
      traits: best,
      share: 0.6,
      among: "base",
      listed,
    }));
  }
  const among = category === ItemCategory.Map ? "base" : "kind";
  // damage and defences first, then the best mods
  const one = traits.length ? traits.slice(0, 2).map((t) => [t]) : [[]];
  return [
    ...one.map((t) => ({ traits: t, share: 0.6, among, listed: DAY }) as const),
    { traits: one[0], share: 0.6, among, listed: "1week" },
  ];
}
const widened = (body: TradeRequest, listed: string): TradeRequest => {
  const out = structuredClone(body);
  out.query.status = { option: "available" };
  const asked = out.query.filters.trade_filters;
  if (asked?.filters.indexed) asked.filters.indexed.option = listed;
  return out;
};

/** listings of one search that are read at most */
const READ = 40;
/** with more hits than this, those are only the bargain bin */
const CROWD = 100;
/** one of a lower item level is a cheaper thing to a crafter */
const whiteLike = (b: WhiteBase, l: PricingResult): Likeness => {
  const short = b.level > 0 && Number(l.itemLevel) < b.level;
  return { like: short ? 0.7 : 1, asGood: !short, more: 0 };
};
const sayTrait = (t: Trait) => t.label.replace(/^\+/, "");
const waitFor = (rules: Iterable<RateLimiter>) =>
  RateLimiter.estimateTime(1, rules);
/** so many close copies are enough to go by */
const ENOUGH = 5;
/**
 * After so many searches without a single hit it goes wider at once. On made-up
 * markets that took a fifth fewer searches where little is up, and the prices
 * came out as near or nearer.
 */
const EMPTY = 2;
/**
 * More than two searches only while there are hardly any sellers. On made-up
 * markets a third and a fourth cost up to half as many again and the prices
 * came out no nearer.
 */
const FEW = 3;
/** to see what weaker or older ones ask, a few will do */
const SOME = 3;
/** what the wider search may take on top, in ms */
const MORE_PATIENCE = 7000;
/** for one item, in ms. Live search gives up a little later. */
const PATIENCE = 14_000;

/** From close copies to looser ones. It stops as soon as there is enough to go by. */
export async function compareWith(
  item: ParsedItem,
  league: string,
  /** searches at most */
  most = 4,
  /** look further when nothing like it is up */
  widen = false,
  /** no listings older than so many seconds; for when you ask once more */
  maxAge?: number,
): Promise<Comparison> {
  const preset = presetOf(item, league);
  const isMap = item.category === ItemCategory.Map;
  const byMods = soldByMods(item);
  const exact =
    (preset.id === "filters.preset_exact" && !isMap && !byMods) ||
    item.rarity === ItemRarity.Normal ||
    item.isUnidentified;
  const traits = exact ? [] : traitsOf(item, preset.stats);
  const seen = new Map<string, PricingResult>();
  const likes = new Map<string, Likeness>();
  let total = 0;
  let cut = false;
  let wide: Wide | undefined;
  let peers: Comparison["peers"];
  const unique = item.rarity === ItemRarity.Unique;

  const run = async (body: TradeRequest) => {
    const list = await requestTradeResultList(body, league, maxAge);
    total = Math.max(total, list.total);
    const from = new Set<string>();
    // the cheapest, then a look further up where the better ones are
    for (const at of [0, 10, 30, 60]) {
      if (at >= 30 && (!traits.length || unique || enough())) break;
      // further up the bargain bin is more of the same: ask for better ones
      if (at >= 10 && crowded(list.total) && !unique) break;
      const ids = list.result.slice(at, at + 10).filter((id) => !seen.has(id));
      if (!ids.length) continue;
      if (seen.size && Date.now() + waitFor(RATE_LIMIT_RULES.FETCH) > until) {
        cut = true;
        break;
      }
      const page = await requestResults(list.id, ids, {
        accountName: AppConfig().accountName,
        maxAge,
      });
      const read = compareAll(item, preset, traits, page, Boolean(wide));
      for (const l of page) {
        const like = read.get(l.id);
        // another kind of item, or one the app can't read
        if (!like && traits.length) continue;
        seen.set(l.id, l);
        from.add(l.id);
        if (like) likes.set(l.id, like);
      }
    }
    const looked = Math.min(1, READ / Math.max(1, list.total));
    for (const id of list.result) {
      const like = likes.get(id);
      if (!like || (!from.has(id) && like.reach == null)) continue;
      likes.set(id, { ...like, reach: Math.max(like.reach ?? 0, looked) });
    }
    return list.total;
  };
  const sellers = (ok: (l: Likeness | undefined) => boolean) =>
    new Set(
      [...seen.values()]
        .filter((l) => !l.isMine && !l.gone && ok(likes.get(l.id)))
        .map((l) => l.accountName),
    ).size;

  // when the site is slow, some listings in time beat all of them too late
  let until = Date.now() + PATIENCE;
  const enough = () => sellers(isNear) >= ENOUGH;
  const crowded = (found: number) => traits.length > 1 && found > CROWD;
  const white = whiteBase(item);
  try {
    if (white) {
      for (const [i, ask] of whiteAsks(white).entries()) {
        if (i >= most || (i && sellers(() => true) >= ENOUGH)) break;
        await run(whiteRequest(item, preset, ask));
      }
      for (const [id, l] of seen) likes.set(id, whiteLike(white, l));
    } else if (unique && traits.length) {
      // any copy first: most uniques cost the same whatever they rolled
      const found = await run(requestFor(item, preset, [], 1));
      if (found > 20 && sellers((l) => Boolean(l?.asGood)) < 3) {
        await run(requestFor(item, preset, traits, 0.93));
      }
    } else {
      const loose = asksFor(traits, item.category ?? undefined, byMods);
      const tight = isMap || byMods ? [] : tightAsks(traits);
      let last = 0;
      for (let i = 0; i < most; i++) {
        // two came back empty: the wider search tells more than a third
        if (widen && i >= (byMods ? EMPTY + 1 : EMPTY) && !total) break;
        const few = sellers(() => true) < FEW;
        const bin = last > CROWD && !sellers(isNear);
        if (i >= 2 && !few && !bin) break;
        if (seen.size && Date.now() > until) {
          cut = true;
          break;
        }
        // so many that only the cheapest were seen: ask for better ones
        const ask =
          tight.length && (!i || last > CROWD) ? tight.shift() : loose.shift();
        if (!ask) break;
        last = await run(
          requestFor(item, preset, ask.traits, ask.share, ask.among, ask.tiers),
        );
        if (ask.tiers) peers ??= { count: last, of: ask.traits.map(sayTrait) };
        if (traits.length ? enough() : sellers(() => true) >= ENOUGH) break;
      }
    }
    if (widen && !sellers(() => true)) {
      until = Math.max(until, Date.now() + MORE_PATIENCE);
      wide = "mods";
      for (const ask of wideAsks(traits, item.category ?? undefined, byMods)) {
        if (sellers(() => true) >= (ask.listed === DAY ? SOME : 1)) break;
        const wait = waitFor(RATE_LIMIT_RULES.SEARCH);
        if (Date.now() + wait > until) {
          // live.ts asks again by itself, and what was asked is remembered
          throw new Pause(wait, true);
        }
        const body = white
          ? whiteRequest(item, preset, { quality: 0, sockets: 0, level: 0 })
          : requestFor(item, preset, ask.traits, ask.share, ask.among);
        total = await run(widened(body, ask.listed));
        if (ask.listed !== DAY && seen.size) wide = "week";
      }
      if (white) {
        for (const [id, l] of seen) likes.set(id, whiteLike(white, l));
      }
      // it did turn up a close one, or nothing at all
      const close = sellers((l) => (l?.like ?? 0) >= CLOSE) > 0;
      if (!sellers(() => true) || (wide === "mods" && close)) wide = undefined;
    }
  } catch (e) {
    // the site's limit stops a later step: go by what is there
    if (!seen.size) throw e;
    cut = true;
    if (white) {
      for (const [id, l] of seen) likes.set(id, whiteLike(white, l));
    }
  }
  return {
    listings: [...seen.values()],
    likes,
    total,
    basis: white ? whiteBasis(item, white) : traits.map((t) => t.label),
    cut,
    wide,
    peers,
  };
}
