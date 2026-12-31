// How sure a trade is, and how much of your money belongs in it. No Vue here,
// so it can be tested alone. Every limit is a rule of thumb: nothing makes a
// trade certain, so the aim is that no single one can hurt you much.
import type { PriceInfo } from "./build";

export type Level = "low" | "some" | "high";
export const SAY_LEVEL: Record<Level, string> = {
  low: "Lower risk",
  some: "Some risk",
  high: "High risk",
};
/** a reason and how heavy it is: 2 or more together is a trade to leave */
export interface Reason {
  text: string;
  weight: 1 | 2;
}
export function levelOf(reasons: Reason[]): Level {
  const sum = reasons.reduce((a, r) => a + r.weight, 0);
  return sum === 0 ? "low" : sum === 1 ? "some" : "high";
}

/** the most of all your money that belongs in one trade */
const SHARE: Record<Level, number> = { low: 0.25, some: 0.12, high: 0 };
/** and in all your trades together; the rest is for gear and maps */
const ALL_IN = 0.5;
/**
 * With less than this, in exalted, a quarter doesn't even buy one chaos. A few
 * maps earn it back, so there twice the share is fine.
 */
const SMALL = 150;

export interface Money {
  /** what you can spend now, in exalted */
  free: number;
  /** what is in trades you have not sold yet */
  tied: number;
}
const twice = (m: Money) => (m.free + m.tied < SMALL ? 2 : 1);
/** What may still go into trades, all together */
export const roomFor = (m: Money): number =>
  Math.max(
    0,
    Math.min(
      m.free,
      (m.free + m.tied) * (twice(m) > 1 ? 0.75 : ALL_IN) - m.tied,
    ),
  );
/** What one more trade at this risk may cost, in exalted */
export const mostFor = (level: Level, m: Money): number =>
  Math.min(roomFor(m), (m.free + m.tied) * SHARE[level] * twice(m));

export type Call = "bargain" | "fair" | "dear" | "unsure";
export interface Judged {
  call: Call;
  /** what is left after selling it on at the list price, in exalted */
  profit: number;
  /** what is left when you have to sell it fast */
  least: number;
  why: string;
}
/** under this much it is not worth the trip */
export const leastProfit = (ask: number) => Math.max(2, ask * 0.25);

/** `info`: the price others ask for the like of it, without this one */
export function judge(ask: number, info: PriceInfo | null): Judged {
  if (!info || info.count < 3) {
    return {
      call: "unsure",
      profit: 0,
      least: 0,
      why: "Too few like it to say what it is worth.",
    };
  }
  const profit = info.list - ask;
  const least = info.quick - ask;
  const sellers = `${info.count} sellers`;
  if (info.trust === "thin") {
    return {
      call: "unsure",
      profit,
      least,
      why: `Nothing close enough to compare among ${sellers}, so this is a guess.`,
    };
  }
  const why = `Compared with ${sellers} in the past 24 hours.`;
  // it has to survive selling it on in a hurry
  if (profit >= leastProfit(ask) && least > 0) {
    return { call: "bargain", profit, least, why };
  }
  return {
    call: info.list < ask * 0.85 ? "dear" : "fair",
    profit,
    least,
    why:
      profit >= leastProfit(ask)
        ? `${why} Others ask as little as this one, so a quick sale leaves nothing.`
        : why,
  };
}

export interface ItemFacts {
  ask: number;
  info: PriceInfo;
  /** hours since it was put up */
  age?: number;
  corrupted: boolean;
  /** how sought-after its mods are, 0 to 100 */
  market: number;
}
/** What can go wrong with buying this one to sell it on */
export function itemRisks(f: ItemFacts): Reason[] {
  const out: Reason[] = [];
  if (f.ask < f.info.list * 0.2) {
    out.push({
      weight: 1,
      text: "Far cheaper than the rest. That is often for a reason, so read every line of it first.",
    });
  }
  if (f.age != null && f.age >= 6) {
    out.push({
      weight: 1,
      text: `Up for ${Math.round(f.age)} hours, so others looked at it and passed.`,
    });
  }
  if (f.info.trust !== "good") {
    out.push({
      weight: 1,
      text: "The ones it is compared with are only roughly like it.",
    });
  }
  if (f.market < 25) {
    out.push({
      weight: 1,
      text: "Few buyers look for its mods, so it can sit for days.",
    });
  }
  if (f.corrupted) {
    out.push({
      weight: 1,
      text: "Corrupted, so nobody can improve it and fewer people want it.",
    });
  }
  return out;
}
