// What you have on sale. The game says nothing when something sells, so you mark
// that yourself. No Vue here, so the rules can be tested alone.
import { Rates, toListPrice } from "./build";
import type { Kind } from "./learn";

export interface Sale {
  key: string;
  name: string;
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
  league?: string;
  /** earlier prices it didn't sell at: over the app's in log, and how long */
  tried?: Array<{ over: number; hours: number; at: number }>;
  /** a gift or a mistake: nothing to learn from */
  skip?: boolean;
}

const HOUR = 36e5;
const KEEP_SOLD = 300;
const KEEP_OPEN = 300;

export type Seen = Pick<
  Sale,
  | "key"
  | "name"
  | "amount"
  | "currency"
  | "ex"
  | "est"
  | "thin"
  | "kind"
  | "league"
>;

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
    ...(seen.est == null &&
      old?.est != null && { est: old.est, thin: old.thin, kind: old.kind }),
    ...(tried.length && { tried }),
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
  const sold = [
    { ...hit, soldAt: now, ...(exact && { exact }) },
    ...list.filter((s) => s.soldAt),
  ].slice(0, KEEP_SOLD);
  return [...list.filter((s) => !s.soldAt && s !== hit), ...sold];
}

/** Marked by mistake: back on sale. */
export function unsell(list: Sale[], key: string, soldAt: number): Sale[] {
  // listed again in the meantime: that one stays, this one is just dropped
  const again = list.some((s) => s.key === key && !s.soldAt);
  return list.flatMap((s) => {
    if (s.key !== key || s.soldAt !== soldAt) return [s];
    if (again) return [];
    const { soldAt: _, exact: __, ...open } = s;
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
