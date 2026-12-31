// What a finished version of an item sells for. One search, on a button press.
import type { ParsedItem } from "@/parser";
import { WEAPON } from "@/parser/meta";
import { AppConfig } from "@/web/Config";
import {
  CATEGORY_TO_TRADE_ID,
  PricingResult,
  createTradeRequest,
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { PriceInfo, priceFromListings } from "./build";
import { DAY } from "./pricer";
import type { SaleCraft } from "./craft";
import { EXPLICIT, listingTypeOf, PSEUDO, tradeIdOf } from "./shop";

type TradeRequest = ReturnType<typeof createTradeRequest>;

/** crits of spells have filters of their own */
const SPELL_KEYS: Record<string, string> = {
  critChance: "spellCrit",
  critDamage: "spellCritDamage",
};

/** the mods the trade search has a filter for */
export const searchable = (key: string | null) =>
  key != null && (key in PSEUDO || key in EXPLICIT);

/**
 * The good mods it has, a tenth lower, and at least one of the mods hoped for,
 * at a middling roll. Null when too little of it can be searched for.
 */
export function finishedRequest(
  item: ParsedItem,
  craft: SaleCraft,
  listingType: string,
): TradeRequest | null {
  const category = CATEGORY_TO_TRADE_ID.get(item.category!);
  const forSpells = (text: string) =>
    /\bfor Spells\b|\bSpell Damage Bonus\b/.test(text);
  // a weapon's own crit chance is another filter than the one known here
  const usable = (key: string | null, text: string) =>
    searchable(key) &&
    (key !== "critChance" || !WEAPON.has(item.category!) || forSpells(text));
  const nameOf = (key: string, text: string) =>
    forSpells(text) ? (SPELL_KEYS[key] ?? key) : key;
  const has = craft.has.filter((m) => usable(m.key, m.text));
  const hope = craft.wanted.filter(
    (w) => usable(w.key, w.best) && !has.some((m) => m.key === w.key),
  );
  if (!category || has.length < 2 || !hope.length) return null;
  const filter = (key: string, min: number) => ({
    id: tradeIdOf(key),
    value: { min: Math.floor(min) },
  });
  return {
    query: {
      status: { option: listingType },
      stats: [
        {
          type: "and",
          filters: has.map((m) =>
            filter(nameOf(m.key!, m.text), m.value * 0.9),
          ),
        },
        {
          type: "count",
          value: { min: 1 },
          filters: hope.map((w) =>
            filter(nameOf(w.key!, w.best), w.value * 0.6),
          ),
        },
      ],
      filters: {
        type_filters: {
          filters: {
            category: { option: category },
            rarity: { option: "nonunique" },
          },
        },
        trade_filters: { filters: { indexed: { option: DAY } } },
      },
    },
    sort: { price: "asc" },
  } as TradeRequest;
}

export async function priceFinished(
  body: TradeRequest,
  league: string,
  toEx: (amount: number, currency: string) => number | null,
): Promise<PriceInfo | null> {
  const list = await requestTradeResultList(body, league);
  if (!list.result.length) return null;
  const found: PricingResult[] = [];
  // the search can bring back other kinds of items, which are sorted out here
  for (const at of [0, 10, 20]) {
    const ids = list.result.slice(at, at + 10);
    if (!ids.length || found.length >= 8) break;
    found.push(
      ...(await requestResults(list.id, ids, {
        accountName: AppConfig().accountName,
      })),
    );
  }
  return priceFromListings(
    found.flatMap((l) => {
      const ex = toEx(l.priceAmount, l.priceCurrency);
      return ex == null || l.gone || l.isMine
        ? []
        : [
            {
              ex,
              seller: l.accountName,
              age: l.age,
              instant: l.isInstantBuyout,
            },
          ];
    }),
  );
}
