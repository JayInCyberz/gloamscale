// Things that sell for more put together than apart. The recipes are
// poe2db.tw/us/Reforging_Bench (three of a kind make the next one up), what the
// items say themselves, and for the Triskelion conquestcapped.com and
// rankedboost.com, read on 31 December 2026. Look again after each patch.
import type { ExchangeRow } from "@/web/background/Prices";
import { type Money, mostFor } from "./risk";

type Row = Pick<ExchangeRow, "name" | "value" | "points" | "volume">;
interface Recipe {
  from: Array<{ name: string; n: number }>;
  to: string;
  where: string;
}

const BENCH = "at the Reforging Bench";
/** each makes the next one of its line, three to one */
const LIQUIDS = [
  "Diluted Liquid Ire",
  "Diluted Liquid Guilt",
  "Diluted Liquid Greed",
  "Liquid Paranoia",
  "Liquid Envy",
  "Liquid Disgust",
  "Liquid Despair",
  "Concentrated Liquid Fear",
  "Concentrated Liquid Suffering",
  "Concentrated Liquid Isolation",
];
const OTHERS: Recipe[] = [
  {
    from: [{ name: "Shattered Triskelion", n: 1 }],
    to: "The Triskelion Reforged",
    where: "at the Verisium Anvil of Expedition",
  },
  {
    from: [{ name: "Simulacrum Splinter", n: 300 }],
    to: "Simulacrum",
    where: "in your bag",
  },
  {
    from: [
      { name: "Origin Cradle", n: 1 },
      { name: "Origin Spark", n: 1 },
    ],
    to: "Origin Core",
    where: "inside the Tower of Origins, so only if you can get in",
  },
];

/** Every recipe whose parts and result the exchange trades */
export function recipes(names: Iterable<string>): Recipe[] {
  const known = new Set(names);
  const three = (name: string, to: string): Recipe => ({
    from: [{ name, n: 3 }],
    to,
    where: BENCH,
  });
  const out = LIQUIDS.slice(1).map((to, i) => three(LIQUIDS[i], to));
  for (const name of known) {
    if (!/ Rune$|\bEssence of /.test(name)) continue;
    if (name.startsWith("Lesser ")) out.push(three(name, name.slice(7)));
    else if (!/^(Greater|Perfect) /.test(name))
      out.push(three(name, `Greater ${name}`));
  }
  return [...out, ...OTHERS].filter(
    (r) => known.has(r.to) && r.from.every((f) => known.has(f.name)),
  );
}

export interface Combo extends Recipe {
  /** in divines, by average prices */
  cost: number;
  brings: number;
  /** 0.08 = 8% more than the parts cost */
  gain: number;
  /** on how many of the known days it brought more than it cost */
  held: number;
  of: number;
  /** how many go through your money at once, 0 = too dear for it */
  times: number;
}

/** what a thing cost on each day of its history, in divines */
const history = (r: Row) => {
  const last = r.points.at(-1);
  return r.points.map((p) =>
    p == null || last == null || last <= -100
      ? null
      : (r.value * (100 + p)) / (100 + last),
  );
};
/** less than this a day, in divines, and the average says little */
const TRADED = 10;
/** under this the whole coins of the exchange eat it */
const LEAST = 0.05;
/** and more than this share of an hour's trade moves the price against you */
const OF_HOUR = 0.05;

/**
 * What pays to put together now: a gap today that was there on all but one day
 * of the week. What your money covers comes first, then what leaves most.
 */
export function combos(rows: Row[], money: Money, divine: number): Combo[] {
  const by = new Map(rows.map((r) => [r.name, r]));
  const out: Combo[] = [];
  for (const r of recipes(by.keys())) {
    const to = by.get(r.to)!;
    const from = r.from.map((f) => ({ n: f.n, row: by.get(f.name)! }));
    if ([to, ...from.map((f) => f.row)].some((x) => x.volume < TRADED))
      continue;
    const cost = from.reduce((a, f) => a + f.n * f.row.value, 0);
    const gain = to.value / cost - 1;
    if (!(gain >= LEAST)) continue;
    const then = from.map((f) => history(f.row));
    let [held, of] = [0, 0];
    history(to).forEach((worth, day) => {
      const paid = from.reduce((a, f, i) => a + f.n * (then[i][day] ?? NaN), 0);
      if (worth == null || !(paid > 0)) return;
      of++;
      if (worth > paid) held++;
    });
    if (of < 4 || held < of - 1) continue;
    const hour = Math.min(
      to.volume / to.value,
      ...from.map((f) => f.row.volume / f.row.value / f.n),
    );
    out.push({
      ...r,
      cost,
      brings: to.value,
      gain,
      held,
      of,
      times: Math.min(
        Math.floor(mostFor("some", money) / (cost * divine)),
        Math.max(1, Math.floor((hour / 24) * OF_HOUR)),
      ),
    });
  }
  return out.sort((a, b) => +!a.times - +!b.times || b.gain - a.gain);
}

/** For somebody who holds a part: what to make of it before selling */
export function sayCombine(c: Combo, name: string): string {
  const rest = c.from.filter((f) => f.name !== name).map((f) => f.name);
  const { n } = c.from.find((f) => f.name === name)!;
  const these = [n > 1 ? `${n} of these` : "it", ...rest].join(" and ");
  return `Make ${these} into ${c.to} first, ${c.where}: it sells for about ${Math.round(c.gain * 100)}% more.`;
}

/** What you hold enough of to put together, the most gain first; in divines */
export function heldCombos(list: Combo[], countOf: (name: string) => number) {
  return list
    .map((c) => {
      const sets = Math.min(
        ...c.from.map((f) => Math.floor(countOf(f.name) / f.n)),
      );
      return { c, sets, more: sets * (c.brings - c.cost) };
    })
    .filter((h) => h.sets > 0)
    .sort((a, b) => b.more - a.more);
}
