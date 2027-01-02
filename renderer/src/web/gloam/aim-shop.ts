// Looks for the piece you are after on the trade site. Runs on a button press only,
// one search and one page of listings each.
import type { ItemCategory } from "@/parser/meta";
import { AppConfig } from "@/web/Config";
import {
  requestResults,
  requestTradeResultList,
} from "@/web/price-check/trade/pathofexile-trade";
import { getTradeEndpoint } from "@/web/price-check/trade/common";
import { type AimMod, hitsIn, leastOf, type Rung } from "./aim";
import { wearer } from "./char-sheet";
import type { FoundPrice, GloamConfig } from "./config";
import { itemClassOf, textOf } from "./pieces";
import { type Aim, readItem } from "./planner";
import {
  buildRequest,
  listingTypeOf,
  PSEUDO,
  readListing,
  tradeIdOf,
} from "./shop";

/** The site allows a search only so much; with the category that is three mods */
const ASKED = 3;
/** nothing is that dear, and it keeps out listings without a price */
const ANY_PRICE = 1_000_000;

export interface Asked {
  mod: AimMod;
  id: string;
  min: number;
}
/** The mods a search asks for, each at the lowest roll that still counts */
export function askedFor(aim: Aim, rung: Rung): Asked[] {
  const out: Asked[] = [];
  for (const mod of aim.mods) {
    if (out.length >= Math.min(ASKED, rung.need)) break;
    const least = leastOf(mod, rung, aim.choices);
    const text = textOf({
      rarity: "Rare",
      name: "Search",
      base: aim.base,
      implicits: [],
      explicits: least.shown.map((l) => ({
        line: `{range:0}${l}`,
        kind: mod.side,
      })),
    });
    const stat = text && readItem(text)?.newMods[0]?.stats[0];
    if (!stat) continue;
    const key = mod.lines.length === 1 ? mod.lines[0].key : null;
    const id =
      key && PSEUDO[key] ? tradeIdOf(key) : stat.stat.trade.ids.explicit?.[0];
    if (id) out.push({ mod, id, min: Math.floor(stat.roll?.value ?? 0) });
  }
  return out;
}

export function aimRequest(
  aim: Aim,
  rung: Rung,
  category: ItemCategory,
  cfg: Pick<GloamConfig, "character" | "level" | "panelStats"> &
    Partial<Pick<GloamConfig, "worn">>,
  listing: string,
) {
  const req = buildRequest(
    { slot: aim.slot, category, must: [], any: [], anyMin: 0 },
    ANY_PRICE,
    wearer(cfg),
    listing,
    cfg.worn,
  );
  req.query.stats = [
    {
      type: "and",
      filters: askedFor(aim, rung).map(({ id, min }) => ({
        id,
        ...(min > 0 && { value: { min } }),
      })),
    },
  ] as typeof req.query.stats;
  return req;
}

/** tells one aim from the next */
export const aimKey = (aim: Aim, rung: Rung) =>
  [
    aim.base,
    rung.need,
    rung.share,
    ...aim.mods.map((m) => `${m.id}@${m.level}`),
  ].join(",");

export async function findAim(
  aim: Aim,
  rung: Rung,
  category: ItemCategory,
  cfg: GloamConfig,
  league: string,
  toEx: (amount: number, currency: string) => number | null,
): Promise<FoundPrice> {
  const body = aimRequest(aim, rung, category, cfg, listingTypeOf());
  const list = await requestTradeResultList(body, league);
  const results = list.result.length
    ? await requestResults(list.id, list.result.slice(0, 10), {
        accountName: AppConfig().accountName,
      })
    : [];
  const good = results
    .flatMap((r) => {
      const read = readListing(r);
      const ex = toEx(r.priceAmount, r.priceCurrency);
      if (!read || !ex) return [];
      const has = hitsIn(
        aim.mods,
        rung,
        read.base,
        itemClassOf(read.base) || aim.itemClass,
        read.item.newMods.length ? linesIn(read.lines) : [],
      );
      return [{ r, ex, has }];
    })
    .filter((x) => x.has.length >= rung.need)
    .sort((a, b) => a.ex - b.ex)[0];
  return {
    at: Date.now(),
    asked: aimKey(aim, rung),
    ex: good?.ex ?? null,
    price: good ? `${good.r.priceAmount} ${good.r.priceCurrency}` : "",
    has: good?.has.map((m) => m.label) ?? [],
    link: `https://${getTradeEndpoint()}/trade2/search/poe2/${encodeURIComponent(league)}/${list.id}`,
    total: list.total,
  };
}
/** the trade site marks words it links as [Name|shown] */
const linesIn = (lines: string[]) =>
  lines.map((l) => l.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1"));
