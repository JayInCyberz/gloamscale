/**
 * Prices worked out from GGG's own record of finished exchange trades, for when
 * the server that all averages come from doesn't answer. It has no uniques and
 * no week to compare with.
 */
import { CHAOS, DIV, EX, loadHours, Trades } from "../gloam/flips";

/** a new hour is out about this long after the one before */
export const HOUR_OLD_MS = 65 * 60_000;

export interface ExchangePrices {
  /** worded like the price server's, so that everything can read it */
  lines: string;
  rates: { exalted: number; chaos?: number };
  /** when the newest trade in it was made */
  at: number;
}

const TYPE = '{"type":"Exchange","lines":';
const round = (n: number) => Number(n.toPrecision(6));

/** What one of each brought on average, in divines */
export function averages(
  hours: Trades[],
  names: Record<string, string>,
): Omit<ExchangePrices, "at"> | null {
  const sum = new Map<string, Map<string, { units: number; paid: number }>>();
  for (const [key, t] of hours.flatMap((h) => [...h])) {
    const money = key.slice(t.a.length + 1);
    if (money !== EX && money !== DIV && money !== CHAOS) continue;
    const of = sum.get(t.a) ?? new Map();
    const so = of.get(money) ?? { units: 0, paid: 0 };
    of.set(money, { units: so.units + t.va, paid: so.paid + t.vb });
    sum.set(t.a, of);
  }
  const each = (a: string, b: string) => {
    const t = sum.get(a)?.get(b);
    return t && t.paid / t.units;
  };
  const exalted = each(DIV, EX);
  if (!exalted) return null;
  const inEx = each(CHAOS, EX);
  const chaos = each(DIV, CHAOS) ?? (inEx && exalted / inEx);
  const worth: Record<string, number> = { [DIV]: 1, [EX]: 1 / exalted };
  if (chaos) worth[CHAOS] = 1 / chaos;

  const rows = [];
  for (const [id, by] of sum) {
    const name = names[id];
    if (!name || id === DIV) continue;
    let units = 0;
    let paid = 0;
    let most = { money: "", paid: 0 };
    for (const [money, t] of by) {
      if (!worth[money]) continue;
      const div = t.paid * worth[money];
      units += t.units;
      paid += div;
      if (div > most.paid) most = { money, paid: div };
    }
    if (!units) continue;
    rows.push({
      // searched for by its first two fields, in this order
      name,
      primaryValue: round(worth[id] ?? paid / units),
      detailsId: name.toLowerCase().replace(/[^a-z\d]+/g, "-"),
      id: name,
      volumePrimaryValue: round(paid / hours.length),
      maxVolumeCurrency:
        most.money === EX ? "exalted" : most.money === DIV ? "divine" : "chaos",
      maxVolumeRate: 0,
      sparkline: { totalChange: 0, data: null },
    });
  }
  if (!rows.length) return null;
  return {
    lines: `${TYPE}${JSON.stringify(rows)}}`,
    rates: { exalted, chaos },
  };
}

export async function exchangePrices(
  league: string,
): Promise<ExchangePrices | null> {
  const { hours, names, asOf } = await loadHours(league);
  const got = averages(hours, names);
  return got && { ...got, at: asOf };
}
