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
import { scoreLine, scoreMods } from "./build";
import { readListing } from "./shop";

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
}
export interface Likeness {
  /** 0 to 1: how much of what makes yours worth something it has too */
  like: number;
  /** at least as good in everything that counts */
  asGood: boolean;
  /** how much more there is on it than on yours, in the points of the traits */
  more: number;
}

const CASTER = new Set([
  ItemCategory.Wand,
  ItemCategory.Staff,
  ItemCategory.Sceptre,
  ItemCategory.Focus,
]);
const PROPERTY: Record<string, [string, number]> = {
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

/** What a buyer of this item pays for, best first. Runes and enchants are not counted. */
export function traitsOf(item: ParsedItem, stats: StatFilter[]): Trait[] {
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
    out.push({ id, label: label(f), value: f.roll.value, pull, filter: f });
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
const inHeader = (f: StatFilter, item: ParsedItem) => {
  if (item.category == null) return false;
  const ref = plain(f.statRef);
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
    if (!f.roll || has.has(f.tradeId[0])) continue;
    has.set(f.tradeId[0], f.roll.value);
    if (!f.hidden && f.tag !== FilterTag.Property && !inHeader(f, item)) {
      points += pullOf(f, item, itemClass);
    }
  }
  return { has, points };
}

export function compareAll(
  item: ParsedItem,
  preset: FilterPreset,
  traits: Trait[],
  listings: PricingResult[],
): Map<string, Likeness> {
  const mine = wholeOf(item, preset.stats).points;
  const out = new Map<string, Likeness>();
  // the search itself asked for these numbers, and only they count
  if (item.category === ItemCategory.Map) {
    for (const l of listings) out.set(l.id, { like: 1, asGood: true, more: 0 });
    return out;
  }
  for (const l of listings) {
    try {
      const read = readListing(l, true);
      if (!read) continue;
      const { has, points } = wholeOf(read.item, presetOf(read.item, "").stats);
      // the site's own numbers, with quality and runes, as in the search
      for (const p of l.displayItem?.nameBlock ?? []) {
        const n = Number(p.value);
        if (n) has.set(p.text, n);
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
 * `share`: how much of each number is asked for. `miss`: how many of the
 * lesser traits a listing may lack. The strongest one is always asked for.
 */
export function requestFor(
  item: ParsedItem,
  preset: FilterPreset,
  traits: Trait[],
  share: number,
  miss: number,
): TradeRequest {
  const filters = {
    ...preset.filters,
    trade: { ...preset.filters.trade, listed: DAY },
  };
  if (!traits.length) return createTradeRequest(filters, preset.stats, item);
  if (share < 0.85) {
    // extra sockets and quality are worth a little, not a search with no results
    delete filters.augmentSockets;
    delete filters.quality;
  }
  const floor = (v: number) => {
    const n = v * share;
    return n >= 10 ? Math.floor(n) : Math.floor(n * 10) / 10;
  };
  const asked = (t: Trait): StatFilter => ({
    ...t.filter,
    disabled: false,
    hidden: undefined,
    roll: { ...t.filter.roll!, min: floor(t.value), max: undefined },
  });
  const must: Trait[] = [];
  const any: Trait[] = [];
  traits.forEach((t, i) => {
    // numbers from the item's own header can't be in an "at least so many of" group
    const header = t.filter.tag === FilterTag.Property;
    if (!i || header || !miss || t.filter.tradeId.length > 1) must.push(t);
    else any.push(t);
  });
  const keep = preset.stats.filter(
    (f) =>
      !f.disabled &&
      (f.tag === FilterTag.Variant || f.not) &&
      !traits.some((t) => t.filter === f),
  );
  const body = createTradeRequest(filters, [...keep, ...must.map(asked)], item);
  const need = any.length - miss;
  if (need > 0) {
    body.query.stats.push({
      type: "count",
      value: { min: need },
      filters: any.map((t) => ({
        id: t.id,
        value: t.filter.roll!.tradeInvert
          ? { max: -floor(t.value) }
          : { min: floor(t.value) },
      })),
    } as TradeRequest["query"]["stats"][number]);
  }
  return body;
}

export interface Comparison {
  listings: PricingResult[];
  likes: Map<string, Likeness>;
  /** put up in the past day, by the widest search */
  total: number;
  basis: string[];
  /** the site wanted a break before the last search */
  cut: boolean;
}

/** From close copies to looser ones. It stops as soon as there is enough to go by. */
export function stepsFor(
  traits: Trait[],
): Array<{ share: number; miss: number }> {
  const n = traits.length;
  if (!n) return [{ share: 1, miss: 0 }];
  const steps = [{ share: 0.85, miss: n >= 4 ? 1 : 0 }];
  steps.push({ share: 0.72, miss: n >= 5 ? 2 : n >= 3 ? 1 : 0 });
  if (n >= 2) steps.push({ share: 0.6, miss: Math.max(1, Math.ceil(n / 2)) });
  return steps;
}

const ENOUGH = 5;

export async function compareWith(
  item: ParsedItem,
  league: string,
  /** searches at most */
  most = 4,
): Promise<Comparison> {
  const preset = presetOf(item, league);
  const isMap = item.category === ItemCategory.Map;
  const exact =
    (preset.id === "filters.preset_exact" && !isMap) ||
    item.rarity === ItemRarity.Normal ||
    item.isUnidentified;
  const traits = exact ? [] : traitsOf(item, preset.stats);
  const seen = new Map<string, PricingResult>();
  const likes = new Map<string, Likeness>();
  let total = 0;
  let cut = false;

  const run = async (body: TradeRequest) => {
    const list = await requestTradeResultList(body, league);
    total = Math.max(total, list.total);
    for (const at of [0, 10]) {
      const ids = list.result.slice(at, at + 10).filter((id) => !seen.has(id));
      if (!ids.length) continue;
      const page = await requestResults(list.id, ids, {
        accountName: AppConfig().accountName,
      });
      for (const l of page) seen.set(l.id, l);
      for (const [id, like] of compareAll(item, preset, traits, page))
        likes.set(id, like);
    }
    return list.total;
  };
  const sellers = (ok: (l: Likeness | undefined) => boolean) =>
    new Set(
      [...seen.values()]
        .filter((l) => !l.isMine && !l.gone && ok(likes.get(l.id)))
        .map((l) => l.accountName),
    ).size;

  const unique = item.rarity === ItemRarity.Unique;
  try {
    if (unique && traits.length) {
      // any copy first: most uniques cost the same whatever they rolled
      const found = await run(requestFor(item, preset, [], 1, 0));
      if (found > 20 && sellers((l) => Boolean(l?.asGood)) < 3) {
        await run(requestFor(item, preset, traits, 0.93, 0));
      }
    } else {
      let first = 0;
      for (const [i, s] of stepsFor(traits).entries()) {
        const found = await run(
          requestFor(item, preset, traits, s.share, s.miss),
        );
        if (!i) first = found;
        if (sellers(() => true) >= ENOUGH || i + 1 >= most) break;
      }
      // plenty, but the cheapest all lack something yours has
      if (
        most > 2 &&
        first > 20 &&
        traits.length &&
        sellers((l) => Boolean(l?.asGood)) < 3
      ) {
        await run(requestFor(item, preset, traits, 0.93, 0));
      }
    }
  } catch (e) {
    // the site's limit stops a later step: go by what is there
    if (!seen.size) throw e;
    cut = true;
  }
  return {
    listings: [...seen.values()],
    likes,
    total,
    basis: traits.map((t) => t.label),
    cut,
  };
}
