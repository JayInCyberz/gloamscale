// From a gap in the exchange feed to a trade for your purse: how many to buy,
// what that brings in whole coins, what it costs in gold and what can go
// wrong. No Vue here, so it can be tested alone.
import type { Flip, Money as Coin } from "./flips";
import { COIN_GOLD, GOLD } from "./gold";
import { type Level, levelOf, type Money, mostFor, type Reason } from "./risk";
import type { Trend } from "./trends";

/** more than this share of what an hour trades moves the price against you */
const OF_HOUR = 0.05;
/** less than this is not worth the clicks, in exalted */
export const LEAST_EX = 0.5;
const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;

/** this far ahead of everything else in three days, a gap closed more often */
const RAN = 0.3;
/**
 * What can go wrong, tried on 14,500 gaps of December 17 to 31: how many would
 * have lost money 12 hours later. Without any of these 6 in 100; not there in
 * every hour 17, a loss in the worst hour 26, a fall within the hours 12, ran
 * far ahead 14 against 9. What lost value over the week did as well as the rest,
 * so that isn't named.
 */
export function flipRisks(f: Flip, trend: Trend | null): Reason[] {
  const out: Reason[] = [];
  if (f.of < 3) {
    out.push({ weight: 1, text: "Only a few hours of trades to go by." });
  } else if (f.held < f.of) {
    out.push({
      weight: 1,
      text: `The gap was there in ${f.held} of the last ${f.of} hours.`,
    });
  }
  if (f.worst <= 0) {
    out.push({
      weight: 2,
      text: `In the worst of these hours it lost ${pct(f.worst)}.`,
    });
  }
  // a fall only matters next to what the gap leaves
  if (f.drift <= -0.05 && -f.drift > f.worst / 2) {
    out.push({
      weight: 1,
      text: `Its price fell ${pct(f.drift)} within these hours.`,
    });
  } else if ((trend?.ahead ?? 0) >= RAN) {
    out.push({
      weight: 1,
      text: `It rose ${pct(trend!.ahead!)} more than the rest in three days, and such a gap closes more often.`,
    });
  }
  if (f.units < 60) {
    out.push({
      weight: 1,
      text: `Only about ${f.units} an hour change hands, so it can take a while.`,
    });
  }
  return out;
}

export interface Stake {
  n: number;
  /** whole coins of the currency you buy with */
  pay: number;
  /** whole coins of the currency you sell for */
  get: number;
  /** after changing back, whole coins of the first currency */
  back: number;
  /** all in exalted */
  cost: number;
  /** left over at the prices of the newest hour */
  gain: number;
  /** left over in the worst one, and when you have to sell for less */
  least: number;
  /** gold for the whole round; `more` = the item's own fee isn't in it */
  gold: number;
  more: boolean;
}

/** what you give up to be the next in line when it doesn't sell */
const GIVE = 0.2;
const up = (x: number) => Math.ceil(x - 1e-9);
const down = (x: number) => Math.floor(x + 1e-9);

/** One round with n of them. The exchange only deals in whole coins. */
export function roundOf(f: Flip, n: number, each: Record<Coin, number>): Stake {
  const pay = up(n * f.buyAt);
  const coins = (sellAt: number) => {
    const get = down(n * sellAt);
    return { get, back: down(get * f.back) };
  };
  const now = coins(f.sellAt);
  const bad = coins((f.sellAt * (1 - GIVE) * (1 + f.worst)) / (1 + f.profit));
  const ex = each[f.buy];
  const fee = GOLD[f.name];
  return {
    n,
    pay,
    ...now,
    cost: pay * ex,
    gain: (now.back - pay) * ex,
    least: (bad.back - pay) * ex,
    gold:
      (fee ?? 0) * n +
      COIN_GOLD[f.sell] * now.get +
      COIN_GOLD[f.buy] * now.back,
    more: fee == null,
  };
}

/** The best round within these limits; null when none is worth it */
export function bestRound(
  f: Flip,
  most: number,
  gold: number | null,
  each: Record<Coin, number>,
): Stake | null {
  const one = f.buyAt * each[f.buy];
  if (!(one > 0)) return null;
  const top = Math.min(
    Math.floor(most / one),
    Math.max(1, Math.floor(f.units * OF_HOUR)),
  );
  let best: Stake | null = null;
  // with hundreds of them rounding hardly matters, so not every number is tried
  const step = Math.max(1, Math.floor(top / 500));
  for (let n = top; n >= 1; n -= step) {
    const s = roundOf(f, n, each);
    if (s.cost > most + 1e-9) continue;
    if (gold != null && s.gold > gold) continue;
    if (!best || s.least > best.least + 1e-9) best = s;
  }
  return best && best.least >= LEAST_EX ? best : null;
}

export interface Row {
  flip: Flip;
  level: Level;
  reasons: Reason[];
  /** null: not for you now, `not` says why */
  stake: Stake | null;
  not: string;
}

export interface Purse extends Money {
  gold: number | null;
}
export function rowsOf(
  flips: Flip[],
  purse: Purse,
  each: Record<Coin, number>,
  trendOf: (name: string) => Trend | null,
  record: Reason | null,
  /** what you still have to sell */
  held: Set<string> = new Set(),
): Row[] {
  return flips
    .map((flip): Row => {
      const reasons = [
        ...flipRisks(flip, trendOf(flip.name)),
        ...(record ? [record] : []),
      ];
      const level = levelOf(reasons);
      const most = mostFor(level, purse);
      const stake =
        level === "high" || held.has(flip.name)
          ? null
          : bestRound(flip, most, purse.gold, each);
      return { flip, level, reasons, stake, not: stake ? "" : why() };
      function why() {
        if (held.has(flip.name))
          return "You still have some. Sell those first.";
        if (level === "high") return "Too risky right now.";
        if (flip.buyAt * each[flip.buy] > most)
          return "One alone is too much of your money.";
        if (purse.gold != null && bestRound(flip, most, null, each))
          return "It takes more gold than you have.";
        return "With so little money, whole coins eat up the profit.";
      }
    })
    .sort(
      (a, b) =>
        Number(!a.stake) - Number(!b.stake) ||
        ORDER[a.level] - ORDER[b.level] ||
        (b.stake?.least ?? 0) - (a.stake?.least ?? 0),
    );
}
/** The least money, in exalted, at which this one is worth doing; null when more
 * money doesn't help. Found in steps of a fifth, so say "about". */
export function moneyFor(
  row: Row,
  purse: Purse,
  each: Record<Coin, number>,
): number | null {
  if (row.stake || row.level === "high" || !purse.free) return null;
  const now = purse.free + purse.tied;
  for (let k = 1.2; now * k < 100_000; k *= 1.2) {
    const most = mostFor(row.level, { free: now * k, tied: 0 });
    if (bestRound(row.flip, most, null, each)) return now * k;
  }
  return null;
}
const ORDER: Record<Level, number> = { low: 0, some: 1, high: 2 };
