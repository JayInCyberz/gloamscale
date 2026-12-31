// What you bought to sell on, and what came of it. Prices are locked in when
// you press, so a later rate can't rewrite the past. No Vue here.
import type { Reason } from "./risk";

export type DealKind = "exchange" | "item";
export interface Deal {
  id: string;
  at: number;
  league: string;
  kind: DealKind;
  name: string;
  /** how many */
  n: number;
  /** paid for all of them, in exalted */
  ex: number;
  /** what the app thought they would bring back, in exalted */
  hope: number;
  /** what the purse gave for it, so the same part can go back in */
  took?: number;
  /** null while you still have it; 0 back is a full loss */
  end: { ex: number; at: number } | null;
}
export const KEEP_DEALS = 200;
export const SAY_KIND: Record<DealKind, string> = {
  exchange: "exchange flips",
  item: "items",
};

export const made = (d: Deal) => (d.end ? d.end.ex - d.ex : 0);

export interface DealBooks {
  done: number;
  won: number;
  net: number;
  /** still waiting to be sold */
  open: number;
  tied: number;
}
export function dealBooks(list: Deal[]): DealBooks {
  const done = list.filter((d) => d.end);
  const open = list.filter((d) => !d.end);
  return {
    done: done.length,
    won: done.filter((d) => made(d) > 0).length,
    net: done.reduce((a, d) => a + made(d), 0),
    open: open.length,
    tied: open.reduce((a, d) => a + d.ex, 0),
  };
}

/** fewer than this and one lucky sale carries them */
export const ENOUGH_DEALS = 5;

/** What your own record says against another one of this kind */
export function recordRisk(list: Deal[], kind: DealKind): Reason | null {
  // the newest ones: you get better, and markets change
  const done = list
    .filter((d) => d.end && d.kind === kind)
    .sort((a, b) => b.end!.at - a.end!.at)
    .slice(0, 15);
  if (done.length < ENOUGH_DEALS) return null;
  const net = done.reduce((a, d) => a + made(d), 0);
  const hoped = done.reduce((a, d) => a + Math.max(0, d.hope - d.ex), 0);
  const last = `Your last ${done.length} ${SAY_KIND[kind]}`;
  if (net <= 0) {
    return { weight: 2, text: `${last} lost money together.` };
  }
  if (hoped > 0 && net < hoped / 2) {
    return {
      weight: 1,
      text: `${last} made ${Math.round((100 * net) / hoped)}% of what was expected.`,
    };
  }
  return null;
}

export function sayDeals(b: DealBooks, fmt: (ex: number) => string): string {
  if (!b.done) return "";
  const what = `${b.done} finished deal${b.done === 1 ? "" : "s"}`;
  const net =
    Math.abs(b.net) < 0.5
      ? "About even"
      : `${b.net > 0 ? "Up" : "Down"} ${fmt(Math.abs(b.net))}`;
  return `${net} after ${what}, ${b.won} of them with a profit.${
    b.done < ENOUGH_DEALS ? " Too few to say if it pays." : ""
  }`;
}
