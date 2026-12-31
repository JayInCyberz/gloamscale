// What Remnant rewards really sold for, from GGG's documented exchange feed.
//
// One price per item is not enough here. A rune worth 2 exalted is also sold
// for 1 chaos or 1 divine by the odd buyer in a hurry, so "the chaos price" of
// it is ten times the exalted price. What counts is what half of all the units
// sold for, whatever they were paid with. Tried on 24 real hours (31 Dec 2026)
// against the hours after: right pick of eight in 96 to 98%, against 69% for
// the price in the currency with the most money in it.
import {
  CHAOS,
  DIV,
  EX,
  exEach,
  fetchHour,
  marketsOf,
  type Money,
  type Trades,
} from "./flips";

export interface Sale {
  ex: number;
  units: number;
  /** what it was paid with, and how many of that for one */
  coin?: Money;
  each?: number;
}
/** what sold in one hour, by item name */
export type HourSales = Map<string, Sale[]>;

export interface SoldFor {
  ex: number;
  units: number;
  /** less than one an hour sold: the price can be off many times over */
  thin: boolean;
}

/** Hours to look back when little is sold; much sold, and the newest few do */
export const HOURS_BACK = 12;
export const LEAST_HOURS = 4;
const PLENTY = 40;

const COIN: Record<string, Money> = {
  [EX]: "exalted",
  [DIV]: "divine",
  [CHAOS]: "chaos",
};
export function salesOf(m: Trades, names: Record<string, string>): HourSales {
  const each = exEach(m);
  const out: HourSales = new Map();
  for (const [key, t] of m) {
    const name = names[t.a];
    const money = key.slice(t.a.length + 1);
    const rate = each[money];
    if (!name || !rate) continue;
    const list = out.get(name) ?? [];
    const paid = t.vb / t.va;
    list.push({
      ex: paid * rate,
      units: t.va,
      coin: COIN[money],
      each: paid,
    });
    out.set(name, list);
  }
  return out;
}

/** The price half of the units went for, or less. Newest hour first. */
export function soldFor(name: string, hours: HourSales[]): SoldFor | null {
  const sales: Sale[] = [];
  let units = 0;
  for (const [i, h] of hours.entries()) {
    if (i >= LEAST_HOURS && units >= PLENTY) break;
    for (const s of h.get(name) ?? []) {
      sales.push(s);
      units += s.units;
    }
  }
  if (!units) return null;
  sales.sort((a, b) => a.ex - b.ex);
  let sum = 0;
  const mid = sales.find((s) => (sum += s.units) >= units / 2)!;
  return { ex: mid.ex, units, thin: units < hours.length };
}

let kept: { league: string; at: Map<number, HourSales> } | undefined;
let names: Record<string, string> | undefined;

/** The last hours of sales, newest first. Hours already here aren't asked for again. */
export async function loadSales(
  league: string,
  back = HOURS_BACK,
): Promise<HourSales[]> {
  names ??= (await (
    await fetch(`${import.meta.env.BASE_URL}data/gloam/exchange-names.json`)
  ).json()) as Record<string, string>;
  if (kept?.league !== league) kept = { league, at: new Map() };
  const { at } = kept;
  const last = Math.floor(Date.now() / 3600e3) * 3600 - 3600;
  const ids = Array.from({ length: HOURS_BACK }, (_, i) => last - i * 3600);
  for (const id of at.keys()) if (id < ids.at(-1)!) at.delete(id);
  const missing = ids.slice(0, back).filter((id) => !at.has(id));
  // a few at a time, newest first; what came counts even when one fails
  for (let i = 0; i < missing.length; i += 4) {
    const got = await Promise.allSettled(
      missing.slice(i, i + 4).map(async (id) => {
        const data = await fetchHour(id);
        if (data) at.set(id, salesOf(marketsOf(data, league), names!));
      }),
    );
    if (got.some((g) => g.status === "rejected")) break;
  }
  return ids.flatMap((id) => at.get(id) ?? []);
}
