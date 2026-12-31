// What the three coins cost in each other, and how that moved. poe.ninja gives
// each one's price in divines and its change in % for the past seven days, so
// one coin in another is one price over the other, day by day.
import type { ExchangeRow } from "../background/Prices";

export type Coin = "divine" | "chaos" | "exalted";
export const COIN_NAME: Record<Coin, string> = {
  divine: "Divine Orb",
  chaos: "Chaos Orb",
  exalted: "Exalted Orb",
};
export interface Rate {
  from: Coin;
  to: Coin;
  /** what one `from` is worth in `to` */
  now: number;
  /** the same for each day, the newest last */
  days: Array<number | null>;
  /** the nearest day before today with a price, and the oldest one */
  day: Before | null;
  week: Before | null;
}
export interface Before {
  ago: number;
  rate: number;
  /** 0.1: it is 10% more now */
  change: number;
}

const PAIRS: Array<[Coin, Coin]> = [
  ["divine", "chaos"],
  ["divine", "exalted"],
  ["chaos", "exalted"],
];

/** said where prices are listed, while they come from the exchange's record */
export const DOWN =
  "poe.ninja's averages can't be reached. Until they can, prices are averages of finished trades from GGG's own exchange record, without the past week.";

/** Empty until both prices are known */
export function ratesOf(rows: ExchangeRow[]): Rate[] {
  const value = (coin: Coin) => {
    // prices are in divines, so that one is always 1
    if (coin === "divine") return { now: 1, on: () => 1 };
    const row = rows.find((r) => r.name === COIN_NAME[coin]);
    if (!row || !(row.value > 0)) return null;
    const today = row.points.at(-1);
    const size = row.points.length;
    return {
      now: row.value,
      on: (ago: number) => {
        const p = row.points[size - 1 - ago];
        return p == null || today == null || p <= -100 || today <= -100
          ? null
          : (row.value * (100 + p)) / (100 + today);
      },
    };
  };
  return PAIRS.flatMap(([from, to]) => {
    const a = value(from);
    const b = value(to);
    if (!a || !b) return [];
    const now = a.now / b.now;
    const days = Array.from({ length: 7 }, (_, i) => {
      const [x, y] = [a.on(6 - i), b.on(6 - i)];
      return x && y ? x / y : null;
    });
    const back = (ago: number): Before | null => {
      const rate = days[6 - ago];
      return rate ? { ago, rate, change: now / rate - 1 } : null;
    };
    const known = [1, 2, 3, 4, 5, 6].flatMap((ago) => back(ago) ?? []);
    return [
      {
        from,
        to,
        now,
        days,
        // an older day is no "since yesterday"
        day: back(1),
        week: known.at(-1) && known.at(-1)!.ago > 1 ? known.at(-1)! : null,
      },
    ];
  });
}

/** "+1.5%", "−12%", "steady" */
export function moved(change: number): string {
  const p = Math.abs(change) * 100;
  if (p < 0.5) return "steady";
  return `${change > 0 ? "+" : "−"}${p < 10 ? Number(p.toFixed(1)) : Math.round(p)}%`;
}

/** What the week says about where to keep savings */
export function keepIn(rates: Rate[]): string {
  const lost = rates.flatMap((r) =>
    r.from === "divine" && r.week && r.week.change >= 0.03
      ? [
          `${r.to === "chaos" ? "Chaos" : "Exalted"} lost ${Math.round((1 - r.week.rate / r.now) * 100)}%`,
        ]
      : [],
  );
  const gained = rates.filter(
    (r) => r.from === "divine" && r.week && r.week.change <= -0.03,
  );
  const span = Math.max(0, ...rates.map((r) => r.week?.ago ?? 0));
  if (!span) return "Too few days with a price to see a direction.";
  if (lost.length) {
    return `${lost.join(" and ")} against the divine in ${span} days. Keep savings in ${
      gained.length ? gained.map((r) => r.to).join(" or ") : "divines"
    } and change when you buy. It can turn at any time.`;
  }
  if (gained.length) {
    return `The divine lost worth against ${gained.map((r) => r.to).join(" and ")} in ${span} days, so there is no hurry to change into divines. It can turn at any time.`;
  }
  return `All three kept their worth within 3% over ${span} days, so it doesn't matter which one you hold.`;
}
