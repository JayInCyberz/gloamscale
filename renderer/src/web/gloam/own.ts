// Prices you set yourself. They win over the looked-up ones until you clear them.
// The loot filter goes by kind of item, so a price on one rare stays on that rare.
import { ItemRarity, ParsedItem } from "@/parser";
import type { ExchangeRow } from "@/web/background/Prices";
import { whiteBase } from "./bases";
import { hash } from "./history";
import { itemKey } from "./quick";

export const COINS = ["exalted", "chaos", "divine"] as const;
export type Coin = (typeof COINS)[number];
/** a stackable, a unique, a white base, or this one item only */
export type OwnKind = "drop" | "unique" | "white" | "item";

export interface OwnTarget {
  kind: OwnKind;
  /** what it goes by: the name, or a mark of this one item */
  key: string;
  name: string;
}
export interface OwnPrice extends OwnTarget {
  /** for one */
  amount: number;
  coin: Coin;
  at: number;
  league: string;
}

const KEEP = 200;

export function ownTarget(item: ParsedItem, name: string): OwnTarget {
  const ref = item.info.refName;
  if (item.rarity === ItemRarity.Unique && item.info.unique) {
    return { kind: "unique", key: ref, name: ref };
  }
  if (whiteBase(item)) return { kind: "white", key: ref, name: ref };
  // stackables carry no rarity here; a skill gem depends on its level
  if (!item.rarity && item.gemLevel == null) {
    return { kind: "drop", key: ref, name: ref };
  }
  return { kind: "item", key: hash(itemKey(item)), name };
}

const same = (o: OwnPrice, t: OwnTarget, league: string) =>
  o.kind === t.kind && o.key === t.key && o.league === league;

export const ownFor = (list: OwnPrice[], t: OwnTarget, league: string) =>
  list.find((o) => same(o, t, league));

export const setOwn = (list: OwnPrice[], price: OwnPrice) =>
  [price, ...list.filter((o) => !same(o, price, price.league))].slice(0, KEEP);

export const clearOwn = (list: OwnPrice[], t: OwnTarget, league: string) =>
  list.filter((o) => !same(o, t, league));

export type OwnEx = Pick<OwnPrice, "kind" | "key"> & { ex: number };

/** The market's rows with your prices in them */
export function ownRows(
  rows: ExchangeRow[],
  own: OwnEx[],
  divEx: number,
): ExchangeRow[] {
  const mine = new Map(
    own.filter((o) => o.kind === "drop").map((o) => [o.key, o.ex / divEx]),
  );
  if (!mine.size) return rows;
  return [
    ...rows.filter((r) => !mine.has(r.name)),
    // you say so, so how much it is traded doesn't matter
    ...[...mine].map(([name, value]) => ({
      name,
      value,
      volume: Infinity,
      change: 0,
      points: [],
    })),
  ];
}
