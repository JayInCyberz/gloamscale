// What can be looked up on the trade site. Most things have a kind of their own
// there; the rest, such as Prospero's Coins, are asked for by name.
import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { GEM } from "@/parser/meta";
import { CATEGORY_TO_TRADE_ID } from "@/web/price-check/trade/pathofexile-trade";

/** Sold by mods of their own, none of which are found on gear */
const BY_MODS = new Set<ItemCategory | undefined>([
  ItemCategory.AssassinCoin,
  ItemCategory.Relic,
  ItemCategory.SanctumRelic,
  ItemCategory.Flask,
  ItemCategory.Charm,
]);
export const soldByMods = (item: ParsedItem) =>
  BY_MODS.has(item.category) &&
  !item.isUnidentified &&
  (item.rarity === ItemRarity.Magic || item.rarity === ItemRarity.Rare);

/** nobody can hand these on */
const BOUND = /^(Gold|Rogue's Marker|Exotic Coinage|.+ Artifact)$/;
const QUEST = /^Item Class: (Quest Items|Instance Local Items)$/m;
export const canAsk = (item: ParsedItem) =>
  !item.isUnidentified &&
  !QUEST.test(item.rawText) &&
  (CATEGORY_TO_TRADE_ID.has(item.category!) ||
    (Boolean(item.info.refName) && !BOUND.test(item.info.refName)));

/** All alike but for their number, so a stack is worth what one brings times that */
export const comesInStacks = (item: ParsedItem) =>
  !item.rarity && item.stackSize != null;

/**
 * No average for it, so one look at the trade site says more than nothing. Not
 * for what drops by the dozen and brings next to nothing: that takes a second press.
 */
export const worthAsking = (item: ParsedItem) => {
  if (!canAsk(item)) return false;
  if (item.category === ItemCategory.AssassinCoin) return true;
  if (item.category && GEM.has(item.category)) {
    return (item.gemLevel ?? 0) >= 19 || (item.quality ?? 0) >= 10;
  }
  return (
    !item.rarity || item.category === ("ExpeditionLogbook" as ItemCategory)
  );
};
