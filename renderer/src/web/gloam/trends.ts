// Sell first or hold, from the last seven days on poe.ninja. Prices there are in
// divines, the one currency that keeps its worth.
//
// The rules were tried on GGG's exchange feed, twenty days of the 1.0 league
// (3 hours of each day, the call from two of them and the outcome from the third):
// - What counts is how something moved next to everything else. What fell 10%
//   behind in three days was 7% further behind three days later; what ran 10%
//   ahead was 5% further ahead. Prices as such rose for 67% of those, against 61%
//   of everything and 51% of the ones behind.
// - Only for well-traded things. For the rest it said nothing, or the reverse.
// - "It has stopped rising, so sell" was wrong more often than right, and so was
//   leaving out what jumps around.
import type { ExchangeRow } from "@/web/background/Prices";

export type TrendCall = "sell" | "hold" | "either" | "unsure";
export interface Trend {
  call: TrendCall;
  /** a few words */
  say: string;
  why: string;
  /** 0.1 = 10% over the last three days and the last one */
  three: number | null;
  day: number | null;
  /** the same three days, less what everything did; only when it is traded
   * enough to say */
  ahead?: number;
}
/** What everything did, to hold one thing's move against */
export interface Drift {
  /** 0.1 = the middle one of the well-traded rose 10% in three days */
  three: number;
  /** traded less than this, a move says nothing */
  least: number;
}

/** under half a divine traded a day, a single trade moves the price */
export const THIN = 0.5;
/** this far from the rest, the lead or the lag mostly lasted */
const FAR = 0.1;
/** the part of all things traded enough to go by, the most traded first */
const BUSY = 0.55;
const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
const moved = (x: number) =>
  Math.abs(x) < 0.005 ? "stood still" : `${x > 0 ? "rose" : "fell"} ${pct(x)}`;

const worth = (points: Array<number | null>) =>
  points.map((p) => (p == null || p <= -100 ? null : 1 + p / 100));
/** over so many days, from the nearest day before that has a price */
function since(v: Array<number | null>, days: number): number | null {
  const last = v.at(-1);
  if (!last) return null;
  for (let i = v.length - 1 - days; i >= 0; i--) {
    if (v[i]) return last / v[i]! - 1;
  }
  return null;
}

type Row = Pick<ExchangeRow, "name" | "points" | "volume">;
export function driftOf(rows: Row[]): Drift {
  const by = rows
    .filter((r) => r.volume >= THIN)
    .sort((a, b) => b.volume - a.volume);
  const busy = by.slice(0, Math.ceil(by.length * BUSY));
  const moves = busy
    .flatMap((r) => since(worth(r.points), 3) ?? [])
    .sort((a, b) => a - b);
  return {
    three: moves[moves.length >> 1] ?? 0,
    least: Math.max(THIN, busy.at(-1)?.volume ?? 0),
  };
}

/** `points`: change in % against the first day, the newest last */
export function trendOf(
  points: Array<number | null>,
  volume = Infinity,
  drift: Drift = { three: 0, least: THIN },
): Trend {
  const v = worth(points);
  const at = { three: since(v, 3), day: since(v, 1) };
  const none = (why: string): Trend => ({
    call: "unsure",
    say: "Can't say",
    why,
    ...at,
  });
  if (v.filter((x) => x != null).length < 4 || at.three == null)
    return none("Too few days with a price to see a direction.");
  if (volume < drift.least)
    return none(
      "Too little of it is traded: for things like this, the past days said nothing about the next ones.",
    );
  const ahead = at.three - drift.three;
  const rest = { ...at, ahead };
  const both = `It ${moved(at.three)} in three days, and most things ${moved(drift.three)}.`;
  if (ahead <= -FAR)
    return {
      call: "sell",
      say: "Sell first",
      why: `${both} What fell behind like this mostly fell further behind, by about 7% in the next three days.`,
      ...rest,
    };
  if (ahead >= FAR)
    return {
      call: "hold",
      say: "Hold",
      why: `${both} What ran ahead like this mostly stayed ahead, by about 5% more in the next three days. One in three was lower by then all the same.`,
      ...rest,
    };
  return {
    call: "either",
    say: "Either way",
    why: `${both} It goes with the rest, so sell when you need the money.`,
    ...rest,
  };
}
/** The same for everything there is, each held against the others */
export function trendsOf<T extends Row>(rows: T[]): Map<string, Trend> {
  const drift = driftOf(rows);
  return new Map(rows.map((r) => [r.name, trendOf(r.points, r.volume, drift)]));
}

/** you pay with these, so there is nothing to sell or hold */
export const COIN = new Set(["Divine Orb", "Exalted Orb"]);

/** The same in one line for a stack in your hands, "" when it says nothing */
export function sayTrend(t: Trend | undefined): string {
  if (t?.call !== "sell" && t?.call !== "hold") return "";
  const [both] = t.why.split(". ");
  return `${t.say}: ${both[0].toLowerCase()}${both.slice(1)}`;
}

/** What a day of keeping your savings in exalted costs; null when it doesn't */
export function savings(ex: Trend): string | null {
  if (ex.three == null || ex.three > -0.03) return null;
  return `Exalted lost ${pct(ex.three)} against the divine in three days. Keep savings in divines and change to exalted when you buy.`;
}

const clock = (utc: number, day: number, zone?: string) =>
  new Date(day - (day % 86400e3) + utc * 3600e3).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zone,
  });
/**
 * When on the day a divine is cheap, in the player's own clock. Read off every
 * hour of the exchange from 18 to 30 December 2026: 16 to 23 UTC stood above
 * the mornings around it, 6 to 13 UTC, on 12 of 12 days, by about 5% in
 * exalted and in chaos alike. Other things showed no such hours. Measure it
 * again when a new league starts.
 */
export function divineHours(now = Date.now(), zone?: string): string {
  const at = (h: number) => clock(h, now, zone);
  return `A divine cost about 5% more between ${at(16)} and ${at(23)} than between ${at(6)} and ${at(13)}, your time, on each of the 12 days checked (December 18 to 30). So change divines into exalted or chaos in the first, and buy divines in the second. Other things had no better hours.`;
}
