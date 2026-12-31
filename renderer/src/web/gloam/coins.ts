// The same rune can bring half as much again when you ask chaos for it instead
// of exalted, because each coin has its own line of buyers on the exchange.
// Worked out from GGG's feed of finished trades. No Vue here.
//
// Tried on 14 real hours (31 Dec 2026), four hours to pick by, the next two to
// check: the coin picked brought more than the usual one in 94 of 100 cases,
// a third more in the middle one.
import type { ExchangeRow } from "../background/Prices";
import type { Money } from "./flips";
import type { HourSales } from "./reward-prices";

export const COIN_HOURS = 4;
/** seen in fewer hours, or fewer an hour: chance, not a price */
const LEAST_SEEN = 3;
const LEAST_UNITS = 4;
/** less than this is lost in the rounding to whole coins */
const FELT = 0.08;

export interface CoinPrice {
  coin: Money;
  /** how many of the coin for one */
  each: number;
  /** the same in exalted */
  ex: number;
  /** how many change hands this way in an hour */
  perHour: number;
}

/** What one brings in each coin, the best first. Newest hour first. */
export function coinsOf(name: string, hours: HourSales[]): CoinPrice[] {
  const last = hours.slice(0, COIN_HOURS);
  const by = new Map<
    Money,
    { units: number; paid: number; ex: number; n: number }
  >();
  for (const h of last) {
    for (const s of h.get(name) ?? []) {
      if (!s.coin || !s.each) continue;
      const sum = by.get(s.coin) ?? { units: 0, paid: 0, ex: 0, n: 0 };
      sum.units += s.units;
      sum.paid += s.units * s.each;
      sum.ex += s.units * s.ex;
      sum.n += 1;
      by.set(s.coin, sum);
    }
  }
  return [...by]
    .filter(
      ([, s]) => s.n >= LEAST_SEEN && s.units / last.length >= LEAST_UNITS,
    )
    .map(([coin, s]) => ({
      coin,
      each: s.paid / s.units,
      ex: s.ex / s.units,
      perHour: s.units / last.length,
    }))
    .sort((a, b) => b.ex - a.ex);
}

/** Drops that bring clearly more in chaos than their average price says */
export interface Lifts {
  league: string;
  /** by name: what one brings, in exalted, and when it was last seen to */
  by: Record<string, { ex: number; at: number }>;
}
const LIFT = 1.25;
/** so many have to be enough for one chaos: you find a few, not a stack of forty */
const FEW = 5;
/** and so many have to go this way in an hour, or yours may wait for a buyer */
const BUSY = 20;
/** a thin line of buyers comes and goes, and the filter shouldn't with it */
const LIFT_LASTS = 12 * 36e5;
const freshLifts = (l: Lifts | null | undefined, league: string, now: number) =>
  Object.entries(l?.league === league ? l.by : {}).filter(
    ([, x]) => now - x.at < LIFT_LASTS,
  );
export function liftsFrom(
  rows: ExchangeRow[],
  divEx: number,
  hours: HourSales[],
  old: Lifts | null | undefined,
  league: string,
  now: number,
): Lifts {
  const by = Object.fromEntries(freshLifts(old, league, now));
  for (const r of rows) {
    const c = coinsOf(r.name, hours).find((x) => x.coin === "chaos");
    if (
      c &&
      c.perHour >= BUSY &&
      c.each * FEW >= 1 &&
      c.ex >= r.value * divEx * LIFT
    ) {
      by[r.name] = { ex: Math.round(c.ex * 10) / 10, at: now };
    }
  }
  return { league, by };
}
/** The same rows, with those at what they bring in chaos */
export function liftRows(
  rows: ExchangeRow[],
  divEx: number,
  lifts: Lifts | null | undefined,
  league: string,
  now: number,
): ExchangeRow[] {
  const by = new Map(freshLifts(lifts, league, now));
  if (!by.size || !divEx) return rows;
  return rows.map((r) => {
    const l = by.get(r.name);
    return l && l.ex > r.value * divEx
      ? { ...r, value: l.ex / divEx, inChaos: true }
      : r;
  });
}

export interface Ask {
  best: CoinPrice;
  /** what most of the money goes through */
  usual: CoinPrice;
  /** 0.4 = 40% more than in the usual coin; 0 when that is the best one */
  more: number;
  /** ask `get` coins for `give` of them; null when you have too few for one coin */
  deal: { give: number; get: number } | null;
  /** how many you need for one coin */
  need: number;
}

/** What to ask for a stack. The exchange only deals in whole coins. */
export function askFor(list: CoinPrice[], count: number): Ask | null {
  if (list.length < 2) return null;
  const usual = list.reduce((a, b) =>
    b.ex * b.perHour > a.ex * a.perHour ? b : a,
  );
  const more = list[0].ex / usual.ex - 1;
  const best = more >= FELT ? list[0] : usual;
  const get = Math.floor(count * best.each + 1e-9);
  return {
    best,
    usual,
    more: best === usual ? 0 : more,
    deal: get
      ? { give: Math.min(count, Math.ceil(get / best.each - 1e-9)), get }
      : null,
    need: Math.ceil(1 / best.each - 1e-9),
  };
}

/** "Ask 3 chaos for 32 of them, 40% more than in exalted" */
export function sayAsk(a: Ask, count: number): string {
  const than = (inWord: string) =>
    a.more >= 1
      ? `${(1 + a.more).toFixed(1).replace(/\.0$/, "")} times what ${a.usual.coin} brings`
      : `${Math.round(a.more * 100)}% more than ${inWord}${a.usual.coin}`;
  if (!a.deal)
    return `${a.best.coin[0].toUpperCase()}${a.best.coin.slice(1)} pays ${than("")}, from ${a.need} of them on`;
  const { give, get } = a.deal;
  const what =
    count === 1 ? "it" : give === count ? `all ${give}` : `${give} of them`;
  return `Ask ${get.toLocaleString("en-US")} ${a.best.coin} for ${what}, ${than("in ")}`;
}
