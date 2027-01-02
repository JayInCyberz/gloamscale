// The small price tag at the cursor. One key press reads one item, as GGG's
// rules ask. Items without a single wanted mod don't use up a search.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import {
  CATEGORY_TO_TRADE_ID,
  PricingResult,
} from "@/web/price-check/trade/pathofexile-trade";
import { canAsk, worthAsking } from "./askable";
import { whiteBase } from "./bases";
import { FitResult, itemKey, JUNK, wornAs } from "./build";
export { itemKey };
import type { WornItem } from "./config";
import { compareWith, Likeness, Wide } from "./pricer";
import { isTablet, isWaystone, readTablet } from "./maps";

/** How long the tag must stay open before a trade search goes out */
export const DWELL_MS = 300;
const KEEP_MS = 30 * 6e4;
/** good enough for when the trade site can't be asked */
const STALE_MS = 24 * 36e5;

export type Plan = "average" | "search" | "none";

export function planFor(
  item: ParsedItem,
  fit: FitResult,
  hasAverage: boolean,
  /** already on sale, so its price matters whatever its mods */
  onSale = false,
  /** the averages are in, so what has none there really has none */
  averagesIn = true,
): Plan {
  if (item.isUnidentified) return "none";
  // lower tiers are cheap enough to find on the ground
  if (isWaystone(item)) {
    return (item.mapTier ?? 0) >= 15 || onSale ? "search" : "none";
  }
  if (onSale && canAsk(item) && !hasAverage && averagesIn) {
    return "search";
  }
  if (item.category === ItemCategory.AssassinCoin) return "search";
  if (isTablet(item)) {
    return readTablet(item).tone !== "low" || item.rarity === ItemRarity.Unique
      ? "search"
      : "none";
  }
  if (item.rarity === ItemRarity.Rare || item.rarity === ItemRarity.Magic) {
    const worthIt = fit.upgrade || fit.market >= JUNK;
    return worthIt && CATEGORY_TO_TRADE_ID.has(item.category!)
      ? "search"
      : "none";
  }
  // an average says little about a base item, whose level and sockets decide
  if (whiteBase(item)?.wanted) return "search";
  if (
    item.rarity === ItemRarity.Normal &&
    item.category !== ItemCategory.Gem &&
    !worthAsking(item)
  ) {
    return "none";
  }
  // the average of a unique mixes good and bad rolls, and lags behind
  if (
    item.rarity === ItemRarity.Unique &&
    CATEGORY_TO_TRADE_ID.has(item.category!)
  ) {
    return "search";
  }
  if (hasAverage) return "average";
  return averagesIn && worthAsking(item) ? "search" : "none";
}

/** The very piece your character wears. It isn't for sale, so nobody is asked. */
export const isWorn = (item: ParsedItem, worn: WornItem[]) =>
  Boolean(wornAs(item, worn));

export interface Found {
  listings: PricingResult[];
  modsMatched: number | null;
  at: number;
  /** by listing id, how close each is */
  likes?: Map<string, Likeness>;
  /** how many were put up in the past day */
  total?: number;
  /** what they were compared on */
  basis?: string[];
  cut?: boolean;
  wide?: Wide;
  /** how many of the past day have its best mods as good or nearly */
  peers?: { count: number; of: string[] };
  /** from an earlier check, because the site could not be asked now */
  stale?: boolean;
}

const found = new Map<string, Found>();

export function remembered(item: ParsedItem, now = Date.now()) {
  const hit = found.get(itemKey(item));
  return hit && now - hit.at < KEEP_MS ? hit : null;
}
/** The same listings up to a day later. Their ages are counted on from then. */
export function stale(item: ParsedItem, now = Date.now()): Found | null {
  const hit = found.get(itemKey(item));
  return hit && now - hit.at < STALE_MS ? { ...hit, stale: true } : null;
}
/** another league, other prices */
export const forgetFound = () => found.clear();

/** One or two searches, close copies first, and more only when hardly anybody
 * sells one. Up to three wider ones follow when nothing like it is up. */
export async function look(
  item: ParsedItem,
  league: string,
  maxAge?: number,
): Promise<Found> {
  const out = {
    ...(await compareWith(item, league, 4, true, maxAge)),
    modsMatched: null,
    at: Date.now(),
  };
  // half an answer is not worth remembering
  if (!out.cut) keep(item, out);
  return out;
}

export function keep(item: ParsedItem, result: Found) {
  if (found.size >= 300) found.delete(found.keys().next().value!);
  found.delete(itemKey(item));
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

/** The name lines of a copied item, "Grim Loop, Topaz Ring"; the app may not know it */
export function nameIn(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const at = lines.findIndex((l) => l.startsWith("Rarity:"));
  const end = lines.findIndex((l, i) => i > at && l.startsWith("----"));
  return at < 0 || end < 0
    ? ""
    : lines
        .slice(at + 1, end)
        .join(", ")
        .slice(0, 80);
}
