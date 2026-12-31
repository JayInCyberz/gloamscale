// What you have on sale. The game says nothing when something sells, so you mark
// that yourself. No Vue here, so the rules can be tested alone.
import { Rates, toListPrice } from "./build";
import type { Kind } from "./learn";
import type { Glyph } from "../ui/art";

/** what stands for a sale from before its base was saved */
export const GLYPH: Record<Kind, Glyph> = {
  weapon: "blade",
  armour: "chest",
  jewellery: "ring",
  jewel: "jewel",
  map: "map",
  other: "coin",
};

export interface Sale {
  key: string;
  name: string;
  /** its main mods, as written on it */
  mods?: string[];
  /** saved before 1.56 on Windows: the name got lost, this is only the base */
  bare?: true;
  /** the price tag, as typed in the game */
  amount: number;
  currency: string;
  /** the tag in exalted when it was last seen */
  ex: number;
  /** first seen on sale */
  at: number;
  /** when the price was last changed */
  pricedAt: number;
  /** when it was last compared with other listings, and what came out */
  checkedAt?: number;
  advice?: { move: "lower" | "raise" | "leave" | "unknown"; label: string };
  soldAt?: number;
  /** sold the moment you said so, not some time before */
  exact?: boolean;
  /** when it was last seen on sale */
  seenAt?: number;
  /** what the app said it was worth, before it learned from sales */
  est?: number;
  thin?: boolean;
  kind?: Kind;
  /** the English name of the base or unique, for its picture */
  art?: string;
  league?: string;
  /** earlier prices it didn't sell at: over the app's in log, and how long */
  tried?: Array<{ over: number; hours: number; at: number }>;
  /** a gift or a mistake: nothing to learn from */
  skip?: boolean;
  /** typed in as sold, so nobody knows how long it was up */
  typed?: boolean;
  /** a sale that looks like this one; you say whether it is */
  maybe?: Maybe;
  /** sales you said were not this one */
  denied?: string[];
  /** marked by reading the game's Sales History, so it can be taken back */
  read?: true;
}
/** Where a sale was seen that could be this listing */
export interface Maybe {
  /** listings that share it are candidates for the same one sale */
  id: string;
  at: number;
  from: "history" | "trade";
  /** what it went for, when that could be read */
  amount?: number;
  currency?: string;
  /** the name as it stands there, or the buyer of a trade */
  said: string;
}

const HOUR = 36e5;
/** many months for most; the server takes 4 MB */
const KEEP_SOLD = 3000;
const KEEP_OPEN = 300;

export type Seen = Pick<
  Sale,
  | "key"
  | "name"
  | "mods"
  | "amount"
  | "currency"
  | "ex"
  | "est"
  | "thin"
  | "kind"
  | "art"
  | "league"
>;

/** Listings saved as "Bladed Shoes, Bladed Shoes" lost their own name */
export const tidy = (list: Sale[]): Sale[] =>
  list.map((s) => {
    const base = /^(.+), \1$/.exec(s.name)?.[1];
    return base ? { ...s, name: base, bare: true as const } : s;
  });
/** "29 Dec, 14:30" */
export const whenOf = (at: number) =>
  new Date(at).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const sayNameless = (n: number) =>
  `${n} of these ${n > 1 ? "were" : "was"} saved without ${n > 1 ? "their names" : "its name"}, a fault now fixed. Check ${n > 1 ? "each" : "it"} once in the game and the name and mods fill in.`;

/** An item of yours with a price tag was looked at */
export function see(
  list: Sale[],
  seen: Seen,
  now: number,
  advice?: Sale["advice"],
): Sale[] {
  const at = list.findIndex((s) => s.key === seen.key && !s.soldAt);
  const old = list[at];
  const same =
    old && old.amount === seen.amount && old.currency === seen.currency;
  const hours = old ? (now - old.pricedAt) / HOUR : 0;
  const tried = [
    ...(old?.tried ?? []),
    // a typing mistake put right at once is no try
    ...(old?.est && !same && hours >= 6
      ? [{ over: Math.log(old.ex / old.est), hours, at: now }]
      : []),
  ].slice(-6);
  const next: Sale = {
    ...seen,
    ...(old?.kind && !seen.kind && { kind: old.kind }),
    ...(old?.league && !seen.league && { league: old.league }),
    ...(seen.est == null &&
      old?.est != null && { est: old.est, thin: old.thin, kind: old.kind }),
    ...(tried.length && { tried }),
    ...(old?.denied && { denied: old.denied }),
    seenAt: now,
    at: old?.at ?? now,
    pricedAt: same ? old.pricedAt : now,
    ...(advice
      ? { advice, checkedAt: now }
      : same && old.advice
        ? { advice: old.advice, checkedAt: old.checkedAt }
        : {}),
  };
  if (old) return list.with(at, next);
  const open = [next, ...list.filter((s) => !s.soldAt)].slice(0, KEEP_OPEN);
  return [...open, ...list.filter((s) => s.soldAt)];
}

/** `exact`: it changed hands just now; otherwise some time since you last saw it */
export function sell(
  list: Sale[],
  key: string,
  now: number,
  exact = false,
): Sale[] {
  const hit = list.find((s) => s.key === key && !s.soldAt);
  if (!hit) return list;
  const { maybe, ...rest } = hit;
  return [
    ...without(
      list.filter((s) => !s.soldAt && s !== hit),
      maybe?.id,
    ),
    ...newest([
      { ...rest, soldAt: now, ...(exact && { exact }) },
      ...list.filter((s) => s.soldAt),
    ]),
  ];
}
/** That sale is accounted for, so it can't be another listing too */
const without = (list: Sale[], id?: string) =>
  id
    ? list.map((s) => {
        if (s.maybe?.id !== id) return s;
        const rest = { ...s };
        delete rest.maybe;
        return rest;
      })
    : list;

export const sellAll = (list: Sale[], keys: string[], now: number): Sale[] =>
  keys.reduce((l, key) => sell(l, key, now), list);

/** It was that sale: at the price it went for, and with the name it had */
export function confirm(list: Sale[], keys: string[], now: number): Sale[] {
  return keys.reduce((l, key) => {
    const s = l.find((x) => x.key === key && !x.soldAt);
    if (!s?.maybe) return l;
    return sell(l.with(l.indexOf(s), settled(s, s.maybe)), key, now);
  }, list);
}
function settled(s: Sale, m: Maybe): Sale {
  const next = { ...s };
  if (s.bare && m.from === "history" && m.said !== s.name) {
    next.name = m.said;
    delete next.bare;
  }
  // in another currency its worth in exalted isn't known here
  if (m.amount && s.amount > 0 && (m.currency ?? s.currency) === s.currency) {
    next.ex = (s.ex * m.amount) / s.amount;
    next.amount = m.amount;
  }
  return next;
}
export const sayMaybe = (m: Maybe) => `${m.said}|${m.amount}|${m.currency}`;
/** Still there. The same sale doesn't come up for it again. */
export const deny = (list: Sale[], key: string): Sale[] =>
  list.map((s) => {
    if (s.key !== key || s.soldAt || !s.maybe) return s;
    const { maybe, ...rest } = s;
    return maybe.from === "history"
      ? { ...rest, denied: [...(s.denied ?? []), sayMaybe(maybe)].slice(-5) }
      : rest;
  });
/** You just traded while a buyer waited for this one */
export const suspect = (list: Sale[], key: string, maybe: Maybe): Sale[] =>
  list.map((s) => (s.key === key && !s.soldAt ? { ...s, maybe } : s));
const newest = (sold: Sale[]) =>
  [...sold].sort((a, b) => b.soldAt! - a.soldAt!).slice(0, KEEP_SOLD);
const sorted = (list: Sale[]) => [
  ...list.filter((s) => !s.soldAt),
  ...newest(list.filter((s) => s.soldAt)),
];

/** What you type in about a listing or a sale */
export interface Typed {
  name: string;
  kind: Kind;
  amount: number;
  currency: string;
  ex: number;
  /** when it went up */
  at?: number;
  soldAt?: number;
}
const is = (s: Sale, key: string, soldAt?: number) =>
  s.key === key && s.soldAt === soldAt;

/** `own` holds what the app knows about it, when it had priced it */
export function type(
  list: Sale[],
  t: Typed,
  now: number,
  own: Pick<Sale, "league" | "est" | "thin" | "mods"> & { key?: string } = {},
): Sale[] {
  const { key: known, est, thin, league, mods } = own;
  // the same item checked in the game later finds its listing again
  const taken = list.some((s) => s.key === known && !s.soldAt);
  const key = known && !taken ? known : `typed-${now.toString(36)}`;
  const { name, kind, amount, currency, ex, soldAt } = t;
  const base = {
    key,
    name,
    kind,
    amount,
    currency,
    ex,
    ...(league && { league }),
    ...(mods?.length && { mods }),
  };
  if (soldAt) {
    // when it went up isn't known, so it says nothing about how fast it sold
    return sorted([
      ...list,
      { ...base, at: soldAt, pricedAt: soldAt, soldAt, typed: true },
    ]);
  }
  const at = Math.min(t.at ?? now, now);
  return sorted([
    { ...base, at, pricedAt: at, seenAt: now, ...(est && { est, thin }) },
    ...list,
  ]);
}

/** Put right what is wrong about a listing or a sale */
export function edit(
  list: Sale[],
  key: string,
  soldAt: number | undefined,
  t: Typed,
  now: number,
): Sale[] {
  const found = list.find((s) => is(s, key, soldAt));
  if (!found) return list;
  const { name, kind, amount, currency, ex } = t;
  const { bare, ...rest } = found;
  const old: Sale = bare && name === found.name ? found : rest;
  if (!soldAt) {
    // a new price is a new try, as when you check it in the game
    const priced = amount !== old.amount || currency !== old.currency;
    const from = priced
      ? see([old], { ...old, amount, currency, ex }, now)[0]
      : old;
    const at = Math.min(t.at ?? from.at, now);
    return list.map((s) =>
      s === found
        ? {
            ...from,
            name,
            kind,
            at,
            pricedAt:
              !priced && old.pricedAt === old.at
                ? at
                : Math.max(at, from.pricedAt),
          }
        : s,
    );
  }
  const when = Math.min(t.soldAt ?? soldAt, now);
  const next: Sale = { ...old, name, kind, amount, currency, ex, soldAt: when };
  if (old.typed) next.at = next.pricedAt = when;
  else {
    next.at = Math.min(old.at, when);
    next.pricedAt = Math.min(old.pricedAt, when);
    // you said when, and that is not "just now"
    if (when !== soldAt) delete next.exact;
  }
  return sorted(list.map((s) => (s === found ? next : s)));
}

export const erase = (list: Sale[], key: string, soldAt?: number) =>
  list.filter((s) => !is(s, key, soldAt));
/** Removed by mistake */
export const restore = (list: Sale[], sale: Sale) =>
  list.some((s) => is(s, sale.key, sale.soldAt))
    ? list
    : sorted([...list, sale]);

const KINDS: Array<[RegExp, Kind]> = [
  [/\b(waystone|tablet|logbook)s?\b/i, "map"],
  [/\b(jewel|emerald|sapphire|ruby|diamond)s?$/i, "jewel"],
  [/\b(ring|amulet|belt|sash|talisman|pendant|locket)s?\b/i, "jewellery"],
  [
    /\b(helm|helmet|cap|hood|mask|circlet|tiara|crown|greathelm|boots|shoes|sandals|greaves|sabatons|gloves|mitts|bracers|cuffs|gauntlets|robe|vest|coat|armour|plate|mail|raiment|garb|jacket|leathers)s?\b/i,
    "armour",
  ],
  [
    /\b(dagger|sword|greatsword|axe|greataxe|mace|hammer|greathammer|maul|bow|crossbow|spear|staff|quarterstaff|wand|sceptre|claw|flail|quiver|shield|buckler|targe|focus|knife|blade|shiv)s?\b/i,
    "weapon",
  ],
];
/** By the words in its name; you can pick another */
export const guessKind = (name: string): Kind =>
  KINDS.find(([r]) => r.test(name))?.[1] ?? "other";

export interface SoldFilter {
  text: string;
  kind: Kind | "";
  /** sold after this moment, 0 = ever */
  since: number;
  /** "" = every league */
  league: string;
  by: "newest" | "dearest" | "cheapest";
}
export const typeOf = (s: Sale): Kind => s.kind ?? guessKind(s.name);
const plain = (t: string) => t.toLowerCase().replace(/['’]/g, "");
export function findSold(list: Sale[], f: SoldFilter): Sale[] {
  const words = plain(f.text).split(/\s+/).filter(Boolean);
  const hits = list.filter(
    (s) =>
      s.soldAt &&
      s.soldAt >= f.since &&
      (!f.kind || typeOf(s) === f.kind) &&
      (!f.league || !s.league || s.league === f.league) &&
      words.every((w) =>
        plain(`${s.name} ${s.currency} ${s.mods?.join(" ") ?? ""}`).includes(w),
      ),
  );
  return hits.sort((a, b) =>
    f.by === "dearest"
      ? b.ex - a.ex
      : f.by === "cheapest"
        ? a.ex - b.ex
        : b.soldAt! - a.soldAt!,
  );
}
/** What they came to, all and by type, the most money first */
export function takings(list: Sale[]) {
  const by = new Map<Kind, { kind: Kind; count: number; ex: number }>();
  for (const s of list) {
    const kind = typeOf(s);
    const k = by.get(kind) ?? { kind, count: 0, ex: 0 };
    k.count += 1;
    k.ex += s.ex;
    by.set(kind, k);
  }
  const kinds = [...by.values()].sort((a, b) => b.ex - a.ex);
  return {
    count: list.length,
    ex: kinds.reduce((a, k) => a + k.ex, 0),
    kinds,
  };
}
/** For a spreadsheet: tabs between the columns */
export function asTable(list: Sale[]): string {
  const clean = (t: string) =>
    // a cell that starts like a formula would be run as one
    t.replace(/[\t\r\n]+/g, " ").replace(/^[=+\-@]/, "'$&");
  return [
    [
      "Sold",
      "Item",
      "Type",
      "Price",
      "Currency",
      "In exalted",
      "League",
      "Mods",
    ],
    ...list.map((s) => [
      new Date(s.soldAt!).toISOString().slice(0, 10),
      clean(s.name),
      typeOf(s),
      String(s.amount),
      s.currency,
      String(Math.round(s.ex * 100) / 100),
      clean(s.league ?? ""),
      clean(s.mods?.join("; ") ?? ""),
    ]),
  ]
    .map((r) => r.join("\t"))
    .join("\n");
}

/** Marked by mistake: back on sale. */
export function unsell(list: Sale[], key: string, soldAt: number): Sale[] {
  // listed again in the meantime: that one stays, this one is just dropped
  const again = list.some((s) => s.key === key && !s.soldAt);
  return list.flatMap((s) => {
    if (s.key !== key || s.soldAt !== soldAt) return [s];
    if (again) return [];
    const open = { ...s };
    delete open.soldAt;
    delete open.exact;
    delete open.read;
    return [open];
  });
}

/** It went for less, or it is no lesson */
export const mend = (
  list: Sale[],
  key: string,
  soldAt: number,
  how: { amount?: number; skip?: boolean },
): Sale[] =>
  list.map((s) => {
    if (s.key !== key || s.soldAt !== soldAt) return s;
    const amount = how.amount && how.amount > 0 ? how.amount : s.amount;
    return {
      ...s,
      amount,
      ex: (s.ex * amount) / s.amount,
      ...(how.skip != null && { skip: how.skip }),
    };
  });

export const drop = (list: Sale[], key: string) =>
  list.filter((s) => s.key !== key || s.soldAt);

export interface Nudge {
  text: string;
  /** worth doing something about now */
  act: boolean;
}

/**
 * What to do about a listing. The hours are a rule of thumb: three days without
 * a sale is where the price check stops trusting other listings too.
 */
export function nudge(s: Sale, now: number, rates: Rates): Nudge {
  const waited = (now - s.pricedAt) / HOUR;
  const looked = s.checkedAt != null ? (now - s.checkedAt) / HOUR : Infinity;
  const move = s.advice?.move;
  if (looked < 24 && (move === "lower" || move === "raise")) {
    return { text: s.advice!.label, act: true };
  }
  if (waited >= 72) {
    const to = toListPrice(s.ex * 0.85, rates);
    return to.amount === s.amount && to.currency === s.currency
      ? { text: "Unsold 3 days. Take it down", act: true }
      : { text: `Unsold 3 days. Try ${to.amount} ${to.currency}`, act: true };
  }
  if (waited >= 24 && looked >= 24) {
    return { text: "Check the price again", act: true };
  }
  return { text: move === "leave" ? "Price is fine" : "", act: false };
}

export function howLong(ms: number): string {
  const h = Math.floor(ms / HOUR);
  if (h < 1) return "under an hour";
  if (h < 48) return `${h} hour${h > 1 ? "s" : ""}`;
  return `${Math.floor(h / 24)} days`;
}

/** Sold since a moment, in exalted at the time */
export const soldSince = (list: Sale[], from: number) => {
  const hits = list.filter((s) => s.soldAt && s.soldAt >= from);
  return { count: hits.length, ex: hits.reduce((sum, s) => sum + s.ex, 0) };
};
