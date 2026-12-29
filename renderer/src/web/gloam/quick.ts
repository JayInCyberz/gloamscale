// The small price tag at the cursor. One key press reads one item, as GGG's
// rules ask. It only searches the trade site for items that could be worth it.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { createPresets } from "@/web/price-check/filters/create-presets";
import {
  CATEGORY_TO_TRADE_ID,
  createTradeRequest,
  PricingResult,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import type { FitResult } from "./build";
import { isTablet, isWaystone, readTablet } from "./maps";

/** How long the tag must stay open before a trade search goes out */
export const DWELL_MS = 300;
const KEEP_MS = 10 * 6e4;

export type Plan = "average" | "search" | "none";

export function planFor(
  item: ParsedItem,
  fit: FitResult,
  hasAverage: boolean,
  /** already on sale, so its price matters whatever its mods */
  onSale = false,
): Plan {
  if (item.isUnidentified || isWaystone(item)) return "none";
  if (onSale && CATEGORY_TO_TRADE_ID.has(item.category!) && !hasAverage) {
    return "search";
  }
  if (isTablet(item)) {
    return readTablet(item).tone === "good" || item.rarity === ItemRarity.Unique
      ? "search"
      : "none";
  }
  if (item.rarity === ItemRarity.Rare || item.rarity === ItemRarity.Magic) {
    const worthIt = fit.upgrade || fit.market >= 22;
    return worthIt && CATEGORY_TO_TRADE_ID.has(item.category!)
      ? "search"
      : "none";
  }
  // an average says little about a base item, whose level and sockets decide
  if (item.rarity === ItemRarity.Normal && item.category !== ItemCategory.Gem) {
    return "none";
  }
  if (hasAverage) return "average";
  return item.rarity === ItemRarity.Unique ? "search" : "none";
}

export interface Found {
  listings: PricingResult[];
  modsMatched: number | null;
  at: number;
}
/** The item without its price tag, so a new tag doesn't make it a new item */
export const itemKey = (item: ParsedItem) =>
  item.rawText
    .replace(/(?:\r?\n-+)?\r?\n(?:[^\r\n:]*: )?~(?:b\/o|price) [^\r\n]*/g, "")
    .trim();

const found = new Map<string, Found>();

export function remembered(item: ParsedItem, now = Date.now()) {
  const hit = found.get(itemKey(item));
  if (hit && now - hit.at < KEEP_MS) return hit;
  found.delete(itemKey(item));
  return null;
}

/** One search and one page of listings, the same search the price check starts with */
export async function look(item: ParsedItem, league: string): Promise<Found> {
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
  const { filters, stats } = all.presets.find((p) => p.id === all.active)!;
  const list = await requestTradeResultList(
    createTradeRequest(filters, stats, item),
    league,
  );
  const listings = list.result.length
    ? await requestResults(list.id, list.result.slice(0, 10), {
        accountName: AppConfig().accountName,
      })
    : [];
  const own =
    item.rarity === ItemRarity.Rare || item.rarity === ItemRarity.Magic;
  const out = {
    listings,
    modsMatched: own ? stats.filter((s) => !s.disabled).length : null,
    at: Date.now(),
  };
  keep(item, out);
  return out;
}

export function keep(item: ParsedItem, result: Found) {
  if (found.size > 200) found.clear();
  found.set(itemKey(item), result);
}

/** Beside the cursor, flipped where it would leave the screen */
export function placeTag(
  at: { x: number; y: number },
  screen: { width: number; height: number },
  size: { width: number; height: number },
  gap = 22,
) {
  const x =
    at.x + gap + size.width > screen.width
      ? at.x - gap - size.width
      : at.x + gap;
  const y =
    at.y + gap + size.height > screen.height
      ? at.y - gap - size.height
      : at.y + gap;
  return { x: Math.max(4, x), y: Math.max(4, y) };
}
