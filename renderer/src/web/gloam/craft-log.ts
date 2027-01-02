// What a craft really cost and what came of it. You count the orbs, the prices
// are locked in the moment you press, so a later price can't rewrite the past.
import type { Coin } from "./goals";

export interface Used {
  name: string;
  count: number;
  /** all of them together, in exalted, at the price when each was used */
  ex: number;
  /** used while no price was known */
  blind?: number;
}
export type Result = "sold" | "kept" | "failed";
export interface Craft {
  id: string;
  at: number;
  league: string;
  name: string;
  /** what the item cost before the first orb, in exalted */
  start: number;
  used: Used[];
  /** what the crafting page said it would take, when it was started there */
  planned?: number;
  /** the orbs and omens of its steps, in order */
  orbs?: string[];
  end: {
    how: Result;
    /** what came back, in exalted; for a kept piece what it is worth to you */
    ex: number;
    /** as you typed it */
    amount?: number;
    coin?: Coin;
    at: number;
  } | null;
}
export const KEEP = 100;

export const COMMON = [
  "Orb of Transmutation",
  "Orb of Augmentation",
  "Regal Orb",
  "Exalted Orb",
  "Chaos Orb",
  "Orb of Annulment",
];

/** a try that failed, and the next one starts on another */
export const NEW_BASE = "New base";
export const orbsIn = (steps: Array<{ use: string; omen?: string }>) => [
  ...new Set(steps.flatMap((s) => [s.use, ...(s.omen ? [s.omen] : [])])),
];
/** the buttons: those of the plan, or the usual ones, and what you used besides */
export const orbsOf = (c: Craft) => [
  ...new Set([
    ...(c.orbs?.length ? [...c.orbs, NEW_BASE] : COMMON),
    ...c.used.map((u) => u.name),
  ]),
];

export const orbCost = (c: Craft) => c.used.reduce((a, u) => a + u.ex, 0);
export const cost = (c: Craft) => (c.start || 0) + orbCost(c);
export const profit = (c: Craft) => (c.end ? c.end.ex - cost(c) : null);

/** One more, or one less at the average it was counted at */
export function use(
  list: Used[],
  name: string,
  by: 1 | -1,
  each: number | null,
): Used[] {
  const old = list.find((u) => u.name === name);
  if (by === 1) {
    const next: Used = {
      name,
      count: (old?.count ?? 0) + 1,
      ex: (old?.ex ?? 0) + (each ?? 0),
    };
    const blind = (old?.blind ?? 0) + (each == null ? 1 : 0);
    if (blind) next.blind = blind;
    return old ? list.map((u) => (u === old ? next : u)) : [...list, next];
  }
  if (!old) return list;
  if (old.count <= 1) return list.filter((u) => u !== old);
  const priced = old.count - (old.blind ?? 0);
  // one without a price goes first, it added nothing
  const next: Used = old.blind
    ? { ...old, count: old.count - 1, blind: old.blind - 1 }
    : { ...old, count: old.count - 1, ex: old.ex - old.ex / priced };
  if (!next.blind) delete next.blind;
  return list.map((u) => (u === old ? next : u));
}

export interface Books {
  done: number;
  sold: number;
  kept: number;
  failed: number;
  spent: number;
  back: number;
  net: number;
  /** the part of `back` that only exists as something you kept */
  keptEx: number;
  open: number;
  /** orbs counted without a price, so the real cost is higher */
  blind: number;
}
export function booksOf(list: Craft[]): Books {
  const done = list.filter((c) => c.end);
  const of = (how: Result) => done.filter((c) => c.end!.how === how);
  const spent = done.reduce((a, c) => a + cost(c), 0);
  const back = done.reduce((a, c) => a + c.end!.ex, 0);
  return {
    done: done.length,
    sold: of("sold").length,
    kept: of("kept").length,
    failed: of("failed").length,
    spent,
    back,
    net: back - spent,
    keptEx: of("kept").reduce((a, c) => a + c.end!.ex, 0),
    open: list.length - done.length,
    blind: done.reduce(
      (a, c) => a + c.used.reduce((n, u) => n + (u.blind ?? 0), 0),
      0,
    ),
  };
}

/** fewer say nothing, one lucky sale carries them */
export const ENOUGH = 5;
export function sayBooks(b: Books, fmt: (ex: number) => string): string {
  if (!b.done) return "";
  const what = `${b.done} finished ${b.done === 1 ? "craft" : "crafts"}`;
  const even = Math.abs(b.net) < Math.max(0.5, b.spent * 0.05);
  const verdict = even
    ? `About even after ${what}.`
    : b.net > 0
      ? `Up ${fmt(b.net)} after ${what}.`
      : `Down ${fmt(-b.net)} after ${what}.`;
  if (b.done < ENOUGH) return `${verdict} Too few to say if it pays.`;
  return `${verdict} ${
    even
      ? "It pays nothing for your time."
      : b.net > 0
        ? "Crafting pays for you."
        : "So far it costs you more than it brings."
  }`;
}

/** Which kind of item earned or lost the most, once there are two kinds */
export function byName(list: Craft[]) {
  const out = new Map<string, { name: string; n: number; net: number }>();
  for (const c of list) {
    const net = profit(c);
    if (net == null) continue;
    const row = out.get(c.name) ?? { name: c.name, n: 0, net: 0 };
    row.n += 1;
    row.net += net;
    out.set(c.name, row);
  }
  return [...out.values()].sort((a, b) => b.net - a.net);
}

/** "planned 12 ex, it took 18" */
export function overPlan(c: Craft): "under" | "over" | null {
  if (!c.planned || !c.end) return null;
  const x = cost(c) / c.planned;
  return x > 1.25 ? "over" : x < 0.8 ? "under" : null;
}
