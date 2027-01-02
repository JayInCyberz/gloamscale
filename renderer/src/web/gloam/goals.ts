// What you are saving for: how close it is, what is left to earn, and about
// how long that takes. No Vue here, so it can be tested alone.

export type Coin = "exalted" | "chaos" | "divine";
export interface Goal {
  id: string;
  name: string;
  /** what it does for you or where it goes, in a few words */
  about: string;
  /** in the currency it was priced in, so it follows the rates */
  amount: number;
  coin: Coin;
  /** poe.ninja knows this name, so the price follows the market */
  live?: string;
  /** when you set it or last changed its price */
  at: number;
  /** for its picture */
  art?: string;
  rarity?: string;
  link?: string;
}
/** what you have on you, typed in */
export interface Purse {
  amount: number;
  coin: Coin;
  /** the currency in your counted stash tabs counts too */
  stash: boolean;
}
/** one finished farming session */
export interface Pace {
  at: number;
  ms: number;
  /** exalted, after what the maps cost */
  net: number;
  maps: number;
}

export const emptyPurse = (): Purse => ({
  amount: 0,
  coin: "exalted",
  stash: true,
});

const DAY = 864e5;
/** sessions older than this say little about now */
const RECENT = 14 * DAY;
/** less than this in all is luck, not a pace */
const ENOUGH = 20 * 6e4;
/** the guides' income comes from strong players; a rule of thumb for the rest */
const SHARE = { good: 1 / 3, slow: 0.1 };

export function keepPace(list: Pace[], next: Pace): Pace[] {
  return next.ms >= 5 * 6e4 ? [...list, next].slice(-30) : list;
}

export type Rate =
  /** your own sessions */
  | { from: "you"; perHour: number; ms: number }
  /** a guide's number, cut down to a range */
  | { from: "farm"; name: string; slow: number; good: number }
  | { from: "none"; why: "loss" | "nothing" };

export function rateOf(
  paces: Pace[],
  farm: { name: string; exPerHour: number } | null,
  now: number,
): Rate {
  const recent = paces.filter((p) => now - p.at < RECENT);
  const ms = recent.reduce((a, p) => a + p.ms, 0);
  if (ms >= ENOUGH) {
    const perHour = recent.reduce((a, p) => a + p.net, 0) / (ms / 36e5);
    return perHour > 0
      ? { from: "you", perHour, ms }
      : { from: "none", why: "loss" };
  }
  return farm && farm.exPerHour > 0
    ? {
        from: "farm",
        name: farm.name,
        slow: farm.exPerHour * SHARE.slow,
        good: farm.exPerHour * SHARE.good,
      }
    : { from: "none", why: "nothing" };
}

export interface Step {
  goal: Goal;
  /** today's price in exalted, null when a rate is missing */
  ex: number | null;
  /** 0 to 1 */
  share: number;
  left: number;
  /** hours to this one, the goals before it included; null = no pace */
  hours: { from: number; to: number } | null;
}

/** Your money goes to the first goal, what is left of it to the next */
export function progress(
  goals: Goal[],
  have: number,
  exOf: (g: Goal) => number | null,
  rate: Rate,
): Step[] {
  let purse = Math.max(0, have);
  let owed = 0;
  return goals.map((goal) => {
    const ex = exOf(goal);
    if (ex == null) return { goal, ex, share: 0, left: 0, hours: null };
    const paid = Math.min(purse, ex);
    purse -= paid;
    const left = ex - paid;
    owed += left;
    const hours =
      left <= 0
        ? { from: 0, to: 0 }
        : rate.from === "you"
          ? { from: owed / rate.perHour, to: owed / rate.perHour }
          : rate.from === "farm"
            ? { from: owed / rate.good, to: owed / rate.slow }
            : null;
    return { goal, ex, share: ex > 0 ? paid / ex : 1, left, hours };
  });
}

const round = (h: number) => (h < 3 ? Math.round(h * 2) / 2 : Math.round(h));
/** "about 3 hours", "roughly 10 to 25 hours" */
export function sayHours(h: { from: number; to: number }): string {
  if (h.to <= 0) return "";
  if (h.to < 0.75) return "less than an hour";
  const [a, b] = [round(h.from), round(h.to)];
  if (b > 200) return "more than 200 hours";
  if (a < 1 && b > 1) return `up to ${b} hours`;
  if (a === b) return `about ${b} hour${b === 1 ? "" : "s"}`;
  return `roughly ${a} to ${b} hours`;
}

/** a typed price of another day may be gone */
export const isOld = (g: Goal, now: number) => !g.live && now - g.at > 2 * DAY;

/** The first goal in one line, for Home and the item sheet */
export function sayStep(s: Step, fmtEx: (ex: number) => string): string {
  if (s.ex == null) return "No rate for its price yet.";
  if (s.left <= 0) return "You can pay for it now.";
  // nothing saved yet: the same price twice says nothing
  const of = s.left < s.ex ? ` of ${fmtEx(s.ex)}` : "";
  return `${fmtEx(s.left)} to go${of}${
    s.hours ? `, ${sayHours(s.hours)} of farming` : ""
  }.`;
}

export interface Errand {
  title: string;
  why: string;
  /** still to earn for all of it, in exalted */
  left: number;
}
/** Several things you save up for, as one errand: what you can pay for now, or
 * the first of them. null when there is only one, or only one you can pay for. */
export function errandOf(
  steps: Step[],
  fmtEx: (ex: number) => string,
): Errand | null {
  const all = steps.filter((s) => s.ex != null);
  if (all.length < 2) return null;
  const cost = (list: Step[]) => fmtEx(list.reduce((a, s) => a + s.ex!, 0));
  const names = (list: Step[]) => {
    const some = [...new Set(list.map((s) => itemOf(s.goal)))];
    return some.length > 4
      ? `${some.slice(0, 3).join(", ")} and ${some.length - 3} more`
      : some.join(", ").replace(/, ([^,]*)$/, " and $1");
  };
  const now = all.filter((s) => s.left <= 0);
  if (now.length === 1) return null;
  const left = all.reduce((a, s) => a + s.left, 0);
  if (now.length)
    return {
      title: `${now.length} things on your list, about ${cost(now)}`,
      why: `You have the money for ${names(now)}. Check that they are still for sale at that price first.`,
      left,
    };
  const [first, ...rest] = all;
  return {
    title: `${first.goal.name}, the first on your list`,
    why: `About ${fmtEx(first.ex!)}. Then ${names(rest)}: about ${cost(all)} for everything.`,
    left,
  };
}

/** "2 × Greater Storm Rune" is two of one item */
export const itemOf = (g: Goal) => g.name.replace(/^\d+ × /, "");
/** "Uncut Support Gem (Level 3) + Greater Jeweller's Orb" is two things to get */
export const PLUS = " + ";
export const itemsOf = (g: Goal) => itemOf(g).split(PLUS);

/** What you wrote down for something you save up for: "Helmet, planned at 1.5 ex";
 * null when it isn't on the list */
export function listedFor(goals: Goal[], names: string[]): string | null {
  const g = goals.find((x) => itemsOf(x).some((n) => names.includes(n)));
  if (!g) return null;
  const coin = { exalted: "ex", chaos: "chaos", divine: "div" }[g.coin];
  const plan = g.amount ? `planned at ${g.amount} ${coin}` : "";
  const all = [g.about, plan].filter(Boolean).join(", ");
  return all && all[0].toUpperCase() + all.slice(1);
}

export function move(goals: Goal[], id: string, by: 1 | -1): Goal[] {
  const at = goals.findIndex((g) => g.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= goals.length) return goals;
  const out = [...goals];
  [out[at], out[to]] = [out[to], out[at]];
  return out;
}
