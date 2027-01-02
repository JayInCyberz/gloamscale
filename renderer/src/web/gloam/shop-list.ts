// Everything to buy from What to fix in one list, with the coin to pay in. The
// exchange deals in whole coins, and one coin can cost far less than another.
import type { CoinPrice } from "./coins";
import type { Money } from "./flips";
import type { Suggestion } from "./suggest";

export interface Need {
  name: string;
  count: number;
}
/** The same rune for two pieces is one line */
export function needsOf(
  steps: Array<Pick<Suggestion, "buy" | "count" | "also">>,
): Need[] {
  const by = new Map<string, number>();
  const add = (name: string, n: number) =>
    by.set(name, (by.get(name) ?? 0) + n);
  for (const s of steps) {
    if (s.buy) add(s.buy, s.count ?? 1);
    if (s.also) add(s.also, 1);
  }
  return [...by].map(([name, count]) => ({ name, count }));
}

/** What is left to buy once your counted stash tabs gave theirs */
export function leftToBuy(
  needs: Need[],
  held: Map<string, number>,
): Array<Need & { have: number }> {
  return needs.map((n) => {
    const have = Math.min(n.count, held.get(n.name) ?? 0);
    return { ...n, count: n.count - have, have };
  });
}

export interface Pay {
  coin: Money;
  /** whole coins to offer */
  coins: number;
  /** what they buy, at least what you need */
  gets: number;
  /** what that is worth in exalted */
  ex: number;
  /** a coin in which one costs clearly more, and how many times as much */
  worse?: { coin: Money; times: number };
}
const EPS = 1e-6;
const CLEARLY = 1.25;
/** The cheapest way to get `count` of it; `list` as from coinsOf */
export function payFor(list: CoinPrice[], count: number): Pay | null {
  if (!list.length) return null;
  const ways = list.map((c) => {
    const coins = Math.max(1, Math.ceil(count * c.each - EPS));
    return {
      one: c.ex,
      coin: c.coin,
      coins,
      gets: Math.max(count, Math.floor(coins / c.each + EPS)),
      ex: coins * (c.ex / c.each),
    };
  });
  const { one, ...best } = ways.reduce((a, b) => (b.ex < a.ex ? b : a));
  // by the price of one: rounding up to a whole divine says nothing about it
  const dear = ways.reduce((a, b) => (b.one > a.one ? b : a));
  return dear.one >= one * CLEARLY
    ? { ...best, worse: { coin: dear.coin, times: dear.one / one } }
    : best;
}
