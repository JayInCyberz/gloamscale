// GGG's documented public Currency Exchange feed: one file per finished hour,
// all leagues, no login.
// https://www.pathofexile.com/developer/docs/reference#currency-exchange
import { Host } from "@/web/background/IPC";

export const EX = "Metadata/Items/Currency/CurrencyAddModToRare";
export const DIV = "Metadata/Items/Currency/CurrencyModValues";
export const CHAOS = "Metadata/Items/Currency/CurrencyRerollRare";
export type Money = "exalted" | "divine" | "chaos";
const MONEY: Record<string, Money> = {
  [EX]: "exalted",
  [DIV]: "divine",
  [CHAOS]: "chaos",
};
const HOURS = 4;

interface FeedHour {
  markets: Array<{
    league: string;
    market_pair: [string, string];
    volume_traded: Record<string, number>;
  }>;
}
interface Trade {
  a: string;
  va: number;
  vb: number;
}
export type Trades = Map<string, Trade>;

export interface Flip {
  id: string;
  name: string;
  buy: Money;
  sell: Money;
  buyAt: number;
  sellAt: number;
  back: number;
  profit: number;
  worst: number;
  units: number;
  held: number;
  of: number;
  /** how the price moved over these hours, 0.1 = up 10% */
  drift: number;
}

export function marketsOf(data: FeedHour, league: string): Trades {
  const out: Trades = new Map();
  for (const m of data.markets ?? []) {
    if (m.league !== league || m.market_pair?.length !== 2) continue;
    const [a, b] = m.market_pair;
    const va = Number(m.volume_traded?.[a]);
    const vb = Number(m.volume_traded?.[b]);
    if (va > 0 && vb > 0) {
      out.set(`${a}|${b}`, { a, va, vb });
      out.set(`${b}|${a}`, { a: b, va: vb, vb: va });
    }
  }
  return out;
}

function price(m: Trades, x: string, money: string) {
  const t = m.get(`${x}|${money}`);
  return t && { p: t.vb / t.va, units: t.va, paid: t.vb };
}

const nameOf = (id: string, names: Record<string, string>) =>
  names[id] ??
  // one the list doesn't have yet: SupportGemPietysMercy
  id
    .split("/")
    .pop()!
    .replace(/^(SupportGem|Currency)(?=[A-Z])/, "")
    .replace(/([a-z])([A-Z\d])/g, "$1 $2");
function drift(hours: Trades[], x: string, money: string): number {
  const p = hours.flatMap((h) => price(h, x, money)?.p ?? []);
  return p.length > 1 ? p[0] / p.at(-1)! - 1 : 0;
}
const idOf = (money: Money) =>
  Object.keys(MONEY).find((k) => MONEY[k] === money)!;

/** Exalted for one of each currency, by its item id */
export function exEach(m: Trades): Record<string, number> {
  const exPer: Record<string, number> = { [EX]: 1 };
  for (const c of [DIV, CHAOS]) {
    const t = price(m, c, EX);
    if (t) exPer[c] = t.p;
  }
  if (!exPer[CHAOS] && exPer[DIV]) {
    const t = price(m, CHAOS, DIV);
    if (t) exPer[CHAOS] = t.p * exPer[DIV];
  }
  return exPer;
}

/**
 * Buy X with one currency, sell it for another, change that back. Prices are
 * hourly averages of finished trades, newest hour first. A flip is listed only
 * if the gap showed in the newest hour and in at least one of the others.
 *
 * An average lies between what sellers in a hurry take and what buyers in a
 * hurry pay. So nobody gets it by trading on the spot, only with an order at
 * that price that waits. The feed's lowest and highest ratios are no help:
 * in most hours somebody sold a divine for a handful of exalted.
 */
export function findFlips(
  hours: Trades[],
  names: Record<string, string>,
  minProfit = 0.04,
): Flip[] {
  // Cheap things really go for several times as much in chaos or divine, since
  // people in a hurry pay a whole coin. Over 14 days up to Dec 30 a gap of more
  // than 100% was still there 12 hours later in 98 of 100 cases. One odd trade
  // makes such a gap too, but not in three hours out of four.
  const MAX_PROFIT = 9;
  const WIDE = 1;
  const MIN_UNITS = 10;
  const MIN_VALUE_EX = 100;

  const calc = (m: Trades) => {
    const res = new Map<
      string,
      Omit<Flip, "name" | "worst" | "held" | "of" | "drift">
    >();
    const exPer = exEach(m);
    const items = new Set([...m.values()].map((t) => t.a));
    for (const x of items) {
      if (MONEY[x]) continue;
      for (const buy of Object.keys(MONEY)) {
        for (const sell of Object.keys(MONEY)) {
          if (buy === sell) continue;
          const b = price(m, x, buy);
          const s = price(m, x, sell);
          const back = price(m, sell, buy);
          if (!b || !s || !back) continue;
          const units = Math.floor(Math.min(b.units, s.units));
          const value = Math.min(
            b.paid * (exPer[buy] ?? 0),
            s.paid * (exPer[sell] ?? 0),
          );
          if (units < MIN_UNITS || value < MIN_VALUE_EX) continue;
          res.set(`${x}>${buy}>${sell}`, {
            id: x,
            buy: MONEY[buy],
            sell: MONEY[sell],
            buyAt: b.p,
            sellAt: s.p,
            back: back.p,
            profit: (s.p * back.p) / b.p - 1,
            units,
          });
        }
      }
    }
    return res;
  };

  const all = hours.map(calc);
  if (!all.length) return [];
  const out: Flip[] = [];
  for (const [key, f] of all[0]) {
    if (f.profit < minProfit || f.profit > MAX_PROFIT) continue;
    const seen = all
      .map((h) => h.get(key)?.profit)
      .filter((p): p is number => p !== undefined);
    const held = seen.filter((p) => p >= minProfit).length;
    if (held < (f.profit > WIDE ? 3 : Math.min(all.length, 2))) continue;
    out.push({
      ...f,
      name: nameOf(f.id, names),
      drift: drift(hours, f.id, idOf(f.buy)),
      held,
      of: all.length,
      worst: Math.min(...seen),
    });
  }
  out.sort((a, b) => b.held - a.held || b.profit - a.profit);
  const best = new Map<string, Flip>();
  for (const f of out) if (!best.has(f.id)) best.set(f.id, f);
  return [...best.values()];
}

const cache = new Map<number, FeedHour>();
let names: Record<string, string> | undefined;

/** One finished hour, or null when it isn't out yet. A whole one is big: keep only what you need. */
export async function fetchHour(id: number): Promise<FeedHour | null> {
  if (cache.has(id)) return cache.get(id)!;
  const res = await Host.proxy(
    `web.poecdn.com/api/currency-exchange/poe2/${id}`,
  );
  if (res.status === 404) return null;
  if (res.status === 429) throw new Error("GGG's feed asked us to slow down.");
  if (!res.ok) throw new Error(`GGG's feed answered ${res.status}.`);
  const data = (await res.json()) as FeedHour;
  if (!Array.isArray(data.markets)) {
    throw new Error("GGG's feed changed its format.");
  }
  return data.markets.length ? data : null; // not published yet
}

async function hour(id: number): Promise<FeedHour | null> {
  const data = await fetchHour(id);
  if (!data) return null;
  cache.set(id, data);
  if (cache.size > HOURS + 1) cache.delete(Math.min(...cache.keys()));
  return data;
}

/** What the exchange trades, name by id */
export async function exchangeNames() {
  return (names ??= (await (
    await fetch(`${import.meta.env.BASE_URL}data/gloam/exchange-names.json`)
  ).json()) as Record<string, string>);
}

/** The newest finished hours, the newest first */
export async function loadHours(league: string) {
  const names = await exchangeNames();
  const last = Math.floor(Date.now() / 3600e3) * 3600 - 3600;
  const got: Array<{ id: number; m: Trades }> = [];
  for (let i = 0; got.length < HOURS && i <= HOURS; i++) {
    try {
      const data = await hour(last - i * 3600);
      if (data) got.push({ id: last - i * 3600, m: marketsOf(data, league) });
    } catch (e) {
      if (!got.length) throw e;
      break; // older hours only confirm, so go on with what we have
    }
  }
  if (!got.length)
    throw new Error(
      "GGG hasn't put out the last hours of trades yet. Press Refresh in a few minutes.",
    );
  if (!got[0].m.size)
    throw new Error(`No exchange trades found for ${league}.`);
  return {
    hours: got.map((g) => g.m),
    names,
    asOf: (got[0].id + 3600) * 1000,
  };
}

export async function loadFlips(league: string) {
  const { hours: all, names, asOf } = await loadHours(league);
  const each = exEach(all[0]);
  return {
    flips: findFlips(all, names),
    /** exalted for one of each, by the same trades */
    each: {
      exalted: 1,
      divine: each[DIV] ?? 0,
      chaos: each[CHAOS] ?? 0,
    } as Record<Money, number>,
    hours: all.length,
    asOf,
  };
}
