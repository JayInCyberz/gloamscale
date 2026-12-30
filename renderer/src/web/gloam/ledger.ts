// What your stash is worth, what a session earned after its waystones and
// tablets, and which Ritual favour to take. Every line comes from one press of
// yours on one item, or from a number you typed.

export interface Row {
  key: string;
  name: string;
  count: number;
  /** each, in exalted, when it was counted; null = no price */
  ex: number | null;
  at: number;
  /** poe.ninja knows it by name, so its price follows the market */
  live?: true;
  /** what it takes to run maps: "waystone", or a tablet's uses left */
  juice?: string;
  /** where the cursor was: a second stack of the same thing lies elsewhere */
  spot?: { x: number; y: number };
  /** for its picture on the recap */
  art?: string;
  rarity?: string;
}
export interface StashTab {
  id: string;
  name: string;
  at: number;
  rows: Row[];
}
export interface Stash {
  tabs: StashTab[];
  /** total at the end of a day, oldest first */
  days: Array<{ day: string; ex: number }>;
}

export interface TabletCost {
  name: string;
  ex: number;
  uses: number;
}
export interface Session {
  /** running since then; null = paused or not started */
  since: number | null;
  /** time before the last pause */
  ran: number;
  maps: number;
  /** one waystone, in exalted */
  way: number;
  tablets: TabletCost[];
  /** anything else you paid */
  other: number;
  loot: Row[];
  /** your own, from the game's log */
  deaths?: number;
  /** who you played when it started, and at what level */
  began?: { charId: string; level: number } | null;
  /** the XP bar in percent, typed in */
  bar?: { from: number | null; to: number | null };
}

export interface Favour {
  key: string;
  name: string;
  count: number;
  ex: number | null;
  tribute: number | null;
  at: number;
}
export interface Board {
  have: number | null;
  rows: Favour[];
}

/** Where the next checked item goes */
export type CountTo =
  null | { to: "tab"; id: string } | { to: "loot" } | { to: "ritual" };

export interface Ledger {
  stash: Stash;
  session: Session;
  board: Board;
  countTo: CountTo;
}
export const emptySession = (): Session => ({
  since: null,
  ran: 0,
  maps: 0,
  way: 0,
  tablets: [],
  other: 0,
  loot: [],
  deaths: 0,
  began: null,
  bar: { from: null, to: null },
});
export const emptyLedger = (): Ledger => ({
  stash: { tabs: [], days: [] },
  session: emptySession(),
  board: { have: null, rows: [] },
  countTo: null,
});

const MOST_ROWS = 400;
/** closer than this is the same stash cell */
const CELL = 30;

/**
 * The same stack checked twice counts once, with its newest number. Stacks have
 * no name of their own, so for them the place tells one from the other.
 */
export function count(rows: Row[], next: Row): Row[] {
  const same = rows.findIndex(
    (r) =>
      r.key === next.key &&
      (!next.live ||
        !r.spot ||
        !next.spot ||
        Math.hypot(r.spot.x - next.spot.x, r.spot.y - next.spot.y) < CELL),
  );
  if (same < 0) return [...rows, next].slice(-MOST_ROWS);
  // a price that is missing now doesn't wipe the one from before
  const ex = next.ex ?? rows[same].ex;
  return rows.map((r, i) => (i === same ? { ...next, ex } : r));
}

const isRow = (r: Row, row: Row) =>
  row.live ? r.live === true && r.name === row.name : r.key === row.key;
/** Typed in: more of a thing that is there already joins its stack */
export function put(rows: Row[], next: Row): Row[] {
  if (!next.live) return [...rows, next].slice(-MOST_ROWS);
  const had = rows
    .filter((r) => isRow(r, next))
    .reduce((a, r) => a + r.count, 0);
  return [
    ...rows.filter((r) => !isRow(r, next)),
    { ...next, count: next.count + had },
  ].slice(-MOST_ROWS);
}
/** The number or the price of one put right; stacks of it become one */
export function amend(
  rows: Row[],
  row: Row,
  to: { count?: number; ex?: number },
): Row[] {
  const at = rows.findIndex((r) => isRow(r, row));
  if (at < 0) return rows;
  const { spot: _, ...one } = rows[at];
  const next = { ...one, count: to.count ?? row.count, ex: to.ex ?? row.ex };
  return rows.flatMap((r, i) => (i === at ? [next] : isRow(r, row) ? [] : [r]));
}

/** Stacks of one thing on one line, dearest first. `price` gives today's price. */
export function sum(rows: Row[], price: (name: string) => number | null) {
  const by = new Map<string, Row & { total: number | null }>();
  for (const r of rows) {
    const ex = (r.live && price(r.name)) || r.ex;
    const id = r.live ? r.name : r.key;
    const old = by.get(id);
    const count = r.count + (old?.count ?? 0);
    by.set(id, { ...r, ex, count, total: ex == null ? null : ex * count });
  }
  const list = [...by.values()].sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  return {
    list,
    ex: list.reduce((a, r) => a + (r.total ?? 0), 0),
    unpriced: list.filter((r) => r.total == null).length,
  };
}

/** One number a day is enough to see where it goes */
export function noteDay(days: Stash["days"], day: string, ex: number) {
  const last = days.at(-1);
  if (last?.day === day) {
    return last.ex === ex ? days : [...days.slice(0, -1), { day, ex }];
  }
  return [...days, { day, ex }].slice(-90);
}

export const perMap = (s: Session) =>
  s.way +
  s.tablets.reduce((a, t) => a + (t.uses > 0 ? t.ex / t.uses : t.ex), 0);

export function result(s: Session, loot: number, now: number) {
  const ms = s.ran + (s.since ? Math.max(0, now - s.since) : 0);
  const cost = s.maps * perMap(s) + s.other;
  const net = loot - cost;
  // a few minutes say nothing about an hour
  const perHour = ms >= 5 * 6e4 ? net / (ms / 36e5) : null;
  return { ms, cost, net, perHour };
}

/**
 * What omens usually cost in Tribute, from ConquestCapped's Ritual rewards
 * guide, updated 27 December 2026. Only used while you have no number.
 */
export const GUIDE_DATE = "27 December 2026";
const USUAL: Array<[RegExp, [number, number]]> = [
  [/(Erasure|Annulment|Chance|Sanctification)$/, [10_000, 18_000]],
  [/(Whittling|the Blessed|Crystallisation)$/, [3500, 6500]],
  [/Catalysing Exaltation$/, [2500, 2500]],
  [/Greater Exaltation$/, [90, 520]],
  [/(Amelioration|(Sinistral|Dextral) Exaltation)$/, [700, 1900]],
  [/(Resurgence|Refreshment|the Ancients|Bartering|Gambling)$/, [90, 520]],
];
export function usualCost(name: string): [number, number] | null {
  if (!name.startsWith("Omen of ")) return null;
  return USUAL.find(([re]) => re.test(name))?.[1] ?? null;
}

export interface Pick extends Favour {
  total: number | null;
  /** exalted for 1000 Tribute */
  rate: number | null;
  /** the Tribute is the guide's, not the one on your screen */
  guess: boolean;
  call: "Take" | "Defer" | "Skip" | "Check";
  why: string;
}
/** Tribute to keep for deferring something good on the last page */
export const KEEP_BACK = 1000;

/**
 * Best value for the Tribute first. With the Tribute you have it fills up from
 * the top; what is worth it but too dear is deferred, for 10 to 15% of its cost.
 */
export function rank(board: Board, minEx: number): Pick[] {
  const picks = board.rows.map((r): Pick => {
    const total = r.ex == null ? null : r.ex * r.count;
    const usual = usualCost(r.name);
    const cost = r.tribute ?? (usual && (usual[0] + usual[1]) / 2);
    return {
      ...r,
      total,
      rate: total != null && cost ? (total / cost) * 1000 : null,
      guess: r.tribute == null && cost != null,
      call: "Check",
      why: "",
    };
  });
  picks.sort(
    (a, b) =>
      (b.rate ?? -1) - (a.rate ?? -1) || (b.total ?? -1) - (a.total ?? -1),
  );
  let left = board.have;
  for (const p of picks) {
    const cost = p.tribute ?? 0;
    if (p.total == null) {
      p.why = "No price. Check it with your price key.";
    } else if (p.total < minEx) {
      p.call = "Skip";
      p.why = "Sells for under your minimum.";
    } else if (left == null || p.tribute == null) {
      p.call = "Take";
      p.why =
        left == null
          ? "Worth it. Type your Tribute to see what you can pay for."
          : "Worth it if you can pay. Type its Tribute.";
    } else if (cost <= left) {
      p.call = "Take";
      p.why = "Best value for what you have left.";
      left -= cost;
    } else if (cost * 0.15 <= left) {
      p.call = "Defer";
      p.why = `Too dear now. Deferring takes about ${Math.round(cost * 0.1)} to ${Math.round(cost * 0.15)} Tribute, and it comes back cheaper.`;
      left -= cost * 0.15;
    } else {
      p.call = "Skip";
      p.why = "Not enough Tribute left, not even to defer it.";
    }
  }
  return picks;
}
