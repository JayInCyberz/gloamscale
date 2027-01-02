// A short list for tonight: what to sell, buy and run in the time you have.
// No Vue here, so it can be tested alone. The minutes are a rule of thumb.
import type { FarmPick } from "./farms";
import type { Bid } from "./gains";
import { both, sayGain, signed } from "./gains";
import type { Errand, Pace, Rate, Step } from "./goals";
import { sayHours } from "./goals";
import type { Place } from "./nav";
import { needsOf } from "./shop-list";
import { costOf, type Suggestion } from "./suggest";
import type { XpAdvice } from "./xp";

export const AIMS = [
  { id: "money", name: "Currency" },
  { id: "xp", name: "XP" },
  { id: "upgrade", name: "An upgrade" },
] as const;
export type Aim = (typeof AIMS)[number]["id"];
export const TIMES = [30, 60, 120, 240] as const;

export interface Plan {
  aim: Aim;
  mins: number;
  at: number;
  /** ids of the steps you ticked */
  done: string[];
}
const LASTS = 12 * 36e5;
/** last night's plan is over */
export const isOn = (p: Plan | null | undefined, now: number): p is Plan =>
  p != null && now - p.at < LASTS;

export interface PlanStep {
  id: "sell" | "order" | "fix" | "buy" | "run" | "after" | "next";
  verb: "Sell" | "Order" | "Buy" | "Fix" | "Run" | "Then" | "Next";
  title: string;
  why: string;
  mins: number;
  to: Place;
}

export interface PlanInput {
  aim: Aim;
  mins: number;
  level: number;
  /** highest waystone tier, 0 = no maps yet */
  tier: number;
  /** best one first */
  farms: FarmPick[];
  xp: XpAdvice;
  /** resistances too low for hard maps */
  weak: string[];
  /** your listings that need a new price */
  due: Array<{ name: string; nudge: { text: string } }>;
  /** what you checked and would sell, in exalted */
  checked: { count: number; ex: number };
  /** currency in your counted tabs that is losing value */
  falling: Array<{ name: string; ex: number }>;
  /** gaps in the exchange that fit your purse, the best first */
  flips: Array<{
    name: string;
    n: number;
    pay: number;
    buy: string;
    get: number;
    sell: string;
    /** left over when things go badly, in exalted */
    least: number;
  }>;
  /** what you bought to sell on and still have */
  held: Array<{ name: string; n: number }>;
  /** what your searches found, best for the money first */
  bids: Bid[];
  /** the next piece or gem to look for */
  next: Suggestion | null;
  /** the first of them that you can buy, when `next` costs nothing */
  piece?: Suggestion | null;
  /** the first piece of gear to replace, for when the evening's money is in */
  gear?: Suggestion | null;
  /** the runes of the first steps, when one trip gets several */
  trip?: Trip | null;
  goal: Step | null;
  /** everything you save up for, when it is more than one thing */
  errand?: Errand | null;
  /** money you have, in exalted; 0 is also "you never said" */
  have: number;
  rate: Rate;
  paces: Pace[];
  now: number;
  divine: number | null;
  fmtEx: (ex: number) => string;
  fmtRange: (low: number, high: number) => string;
}
export interface Tonight {
  steps: PlanStep[];
  /** what to expect from it, one or two sentences */
  expect: string;
}

export interface Trip {
  /** how many of the steps it covers */
  steps: number;
  title: string;
  why: string;
  /** "+53% damage, +28% survival" for all of them together, or nothing */
  brings: string;
}
/** The first steps of What to fix while they are runes: you buy those together */
export function runeTrip(
  steps: Suggestion[],
  priceOf: (name: string) => number | null | undefined,
  fmtEx: (ex: number) => string,
  /** survival by step, see step-gains.ts */
  lives: Record<string, number> = {},
): Trip | null {
  const end = steps.findIndex((s) => !s.id.startsWith("rune-") || !s.buy);
  const runes = end < 0 ? steps : steps.slice(0, end);
  if (runes.length < 2) return null;
  const gains = new Map<string, { from: number; to: number }>();
  for (const g of runes.flatMap((s) => s.gains))
    gains.set(g.el, { from: gains.get(g.el)?.from ?? g.from, to: g.to });
  const costs = runes.map((s) => costOf(s, priceOf));
  const all = costs.every((c) => c != null)
    ? `, about ${fmtEx(costs.reduce<number>((a, c) => a + c!, 0))} in all`
    : "";
  const said = [...gains].map(([el, g]) => `${el} ${g.from}% to ${g.to}%`);
  const damage = runes.reduce(
    (a, s) => a * (1 + (s.more ?? 0)) ** (s.count ?? 1),
    1,
  );
  const survival = runes.reduce((a, s) => a * (1 + (lives[s.id] ?? 0)), 1);
  const brings = [
    damage > 1.005 && `${signed(damage - 1)} damage`,
    survival > 1.005 && `${signed(survival - 1)} survival`,
  ]
    .filter(Boolean)
    .join(" and ");
  const names = needsOf(runes).map((n) =>
    n.count > 1 ? `${n.count} × ${n.name}` : n.name,
  );
  const list = [names.slice(0, -1).join(", "), names.at(-1)]
    .filter(Boolean)
    .join(" and ");
  return {
    steps: runes.length,
    title: `Runes for your first ${runes.length} steps${all}`,
    brings,
    why: `${list}.${brings && ` Together about ${brings}.`}${said.length ? ` ${cap(said.join(", "))}.` : ""}`,
  };
}

const GUESS = 6;
/** less than this isn't worth a stop */
const WORTH = 5;
const RECENT = 14 * 864e5;
const five = (n: number) => Math.max(5, Math.round(n / 5) * 5);
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** minutes a map takes you, from your timed sessions */
export function mapPace(paces: Pace[], now: number) {
  const own = paces.filter((p) => p.maps > 0 && now - p.at < RECENT);
  const maps = own.reduce((a, p) => a + p.maps, 0);
  return maps >= 3
    ? { mins: own.reduce((a, p) => a + p.ms, 0) / 6e4 / maps, own: true }
    : { mins: GUESS, own: false };
}

/** What this farm brings in so many minutes; null when nobody knows */
function income(s: PlanInput, pick: FarmPick | undefined, mins: number) {
  const h = mins / 60;
  if (s.rate.from === "you") {
    return { low: s.rate.perHour * h, high: s.rate.perHour * h, own: true };
  }
  if (!pick?.rate || !s.divine) return null;
  // your own numbers say it doesn't pay, so a guide's would only mislead
  if (s.rate.from === "none" && s.rate.why === "loss") return null;
  // the same tenth to a third of a strong player's income as under goals.ts
  const ex = pick.rate * s.divine * h;
  return { low: ex / 10, high: ex / 3, own: false };
}

export function planTonight(s: PlanInput): Tonight {
  const steps: PlanStep[] = [];

  // ---- money that is lying about comes first: it can sell while you play
  const sell: string[] = [];
  let sellMins = 0;
  let to: Place = { tab: "market", view: "selling" };
  if (s.held.length) {
    to = { tab: "market", view: "flips" };
    sell.unshift(
      `${s.held
        .slice(0, 2)
        .map((h) => `${h.n} × ${h.name}`)
        .join(
          " and ",
        )} from your flips ${s.held.length + s.held[0].n > 2 ? "are" : "is"} still to sell.`,
    );
    sellMins += 2;
  }
  if (s.falling.length) {
    to = { tab: "market", view: "movers" };
    const names = s.falling.slice(0, 2).map((f) => f.name);
    const rest = s.falling.length - names.length;
    sell.unshift(
      `${names.join(rest ? ", " : " and ")}${rest ? ` and ${rest} more` : ""} lost value over the past days, about ${s.fmtEx(s.falling.reduce((a, f) => a + f.ex, 0))} in your counted tabs.`,
    );
    sellMins += 3;
  }
  if (s.checked.count && s.checked.ex >= WORTH) {
    to = { tab: "market", view: "checked" };
    sell.unshift(
      `${count(s.checked.count, "item")} you checked would sell for about ${s.fmtEx(s.checked.ex)}. List what you haven't yet.`,
    );
    sellMins += Math.min(10, s.checked.count);
  }
  if (s.due.length) {
    to = { tab: "market", view: "selling" };
    sell.unshift(
      s.due.length === 1
        ? `${s.due[0].name}: ${lower(s.due[0].nudge.text)}.`
        : `${s.due.length} listings need a look, ${s.due[0].name} first.`,
    );
    sellMins += Math.min(10, s.due.length * 2);
  }
  if (sell.length) {
    steps.push({
      id: "sell",
      verb: "Sell",
      title: s.due.length
        ? s.due.length === 1
          ? "Reprice your listing"
          : `Reprice ${s.due.length} listings`
        : s.checked.count && s.checked.ex >= WORTH
          ? "List what you checked"
          : `Sell your ${(s.falling[0] ?? s.held[0]).name}`,
      why: `${sell.join(" ")} Do it first, so it can sell while you play.`,
      mins: five(Math.min(sellMins, s.mins * 0.2)),
      to,
    });
  }

  // ---- orders on the exchange fill while you play
  const [flip] = s.flips;
  if (flip && s.aim !== "xp") {
    const more = s.flips.length - 1;
    steps.push({
      id: "order",
      verb: "Order",
      title: `${flip.n} × ${flip.name} for ${flip.pay} ${flip.buy}`,
      why: `Once you have them, offer them for ${flip.get} ${flip.sell}. That leaves about ${s.fmtEx(flip.least)}. Orders wait at the exchange while you play.${more ? ` ${more === 1 ? "One more" : `${more} more`} like it under Flips.` : ""}`,
      mins: 5,
      to: { tab: "market", view: "flips" },
    });
  }

  const wrap = s.mins >= 60 ? 10 : 5;
  const left = () => s.mins - wrap - steps.reduce((a, x) => a + x.mins, 0);

  // ---- where to
  const open = s.tier ? s.farms.filter((f) => !f.blockers.length) : [];
  /** a short evening has to earn back what the farm costs to set up */
  const pays = (f: FarmPick) => {
    const got = income({ ...s, rate: NONE }, f, left() - 5);
    return got != null && (f.startEx ?? 0) <= got.high;
  };
  const farm = open.find(pays) ?? open.find((f) => f.rate) ?? open[0];

  const { goal } = s;
  const ready = goal?.ex != null && goal.left <= 0;
  const buy = (():
    (Omit<PlanStep, "id" | "verb" | "mins"> & { verb?: "Fix" }) | null => {
    if (s.aim === "upgrade" && s.errand) {
      const { title, why } = s.errand;
      return { title, why, to: { tab: "character", view: "goal" } };
    }
    // tonight is for the upgrade, or it is already paid for
    if (s.aim === "upgrade" && ready) {
      return {
        title: goal.goal.name,
        why: `You have the ${s.fmtEx(goal.ex!)} for it. Check that it is still for sale at that price first.`,
        to: { tab: "character", view: "goal" },
      };
    }
    if (s.aim !== "money") {
      const bid = [...s.bids]
        .filter((b) => b.ex <= s.have)
        .filter((b) => s.aim === "upgrade" || (b.gain.survival ?? 0) >= 0.01)
        .sort((a, b) =>
          s.aim === "xp"
            ? (b.gain.survival ?? 0) - (a.gain.survival ?? 0)
            : both(b.gain) - both(a.gain),
        )[0];
      if (bid) {
        return {
          title: bid.name,
          why:
            `${bid.slot}, ${s.fmtEx(bid.ex)}: ${sayGain(bid.gain)}.` +
            (s.aim === "xp"
              ? " A death costs XP, so staying alive comes first."
              : " The most you can get for the money you have."),
          to: { tab: "character", view: "fix" },
        };
      }
      if (s.trip)
        return {
          title: s.trip.title,
          why: s.trip.why,
          to: { tab: "character", view: "fix" },
        };
      if (s.next) return fromFix(s.next);
    }
    if (s.aim !== "xp" && farm && (farm.startEx ?? 0) > 0) {
      return {
        title: `Supplies for ${farm.farm.name}`,
        why: `About ${s.fmtEx(farm.startEx!)} to start: ${farm.farm.startNote}.`,
        to: { tab: "farm", view: "where" },
      };
    }
    return null;
  })();
  if (buy) steps.push({ id: "buy", verb: "Buy", mins: 5, ...buy });
  // a free fix comes first, but an evening for an upgrade names one as well
  if (s.aim === "upgrade" && buy?.verb === "Fix" && s.piece) {
    steps.at(-1)!.id = "fix";
    steps.push({ id: "buy", verb: "Buy", mins: 5, ...fromFix(s.piece) });
  }

  // ---- the evening itself
  const mins = Math.max(10, left());
  const pace = mapPace(s.paces, s.now);
  const maps = Math.max(1, Math.round(mins / pace.mins));
  const many = `about ${count(maps, "map")}${pace.own ? " at your pace" : `, if one takes you ${GUESS} minutes`}`;
  const money = s.tier ? income(s, farm, mins) : null;
  if (!s.tier) {
    steps.push({
      id: "run",
      verb: "Run",
      title: s.xp.text,
      why: s.xp.why,
      mins,
      to: { tab: "xp" },
    });
  } else if (s.aim === "xp" || !farm) {
    steps.push({
      id: "run",
      verb: "Run",
      title: s.xp.text,
      why:
        s.aim === "xp" || !s.farms[0]
          ? `${cap(many)}. ${s.xp.why}`
          : `${cap(many)}. ${s.farms[0].farm.name} still needs ${s.farms[0].blockers.join(" and ")}.`,
      mins,
      to: { tab: "xp" },
    });
  } else {
    steps.push({
      id: "run",
      verb: "Run",
      title: farm.farm.name,
      why: [
        farm.farm.tier ? `${cap(many)}.` : "",
        farm.farm.steps[0] ?? "",
        farm.farm.tablets,
      ]
        .filter(Boolean)
        .join(" "),
      mins,
      to: { tab: "farm", view: "where" },
    });
  }

  steps.push({
    id: "after",
    verb: "Then",
    title: "Price what dropped and list it",
    why: "What is up tonight can sell before you play again.",
    mins: wrap,
    to: { tab: "market", view: "checked" },
  });

  // what the evening was for, where the first purchase was a small one
  if (
    s.aim === "upgrade" &&
    s.gear &&
    !steps.some((x) => x.title === s.gear!.title)
  )
    steps.push({
      id: "next",
      verb: "Next",
      title: s.gear.title,
      why: `With what you make tonight. ${s.gear.why} Find one there looks for the best one you can pay for, and Craft it says what making one costs.`,
      mins: 0,
      to: { tab: "character", view: "fix" },
    });

  return { steps, expect: expectOf(s, money) };
}
/** a line of What to fix as a step */
const fromFix = (f: Suggestion) => ({
  ...((!f.want || f.group === "cheap") && !f.buy && { verb: "Fix" as const }),
  title: f.title,
  why:
    f.gains
      .map((g) => `${cap(g.el)} ${g.from}% to ${g.to}%. `)
      .slice(0, 2)
      .join("") +
    f.why +
    (f.want && f.group !== "cheap"
      ? " Press Find one there, and this list picks the best one you can pay for."
      : ""),
  to: { tab: "character", view: "fix" } as Place,
});
const NONE: Rate = { from: "none", why: "nothing" };

function expectOf(
  s: PlanInput,
  money: { low: number; high: number; own: boolean } | null,
): string {
  if (!money || s.aim === "xp") {
    return s.aim === "xp" && s.tier
      ? `Skip a boss or a mod you can't handle, because a death costs XP.${
          s.weak.length
            ? ` Your ${list(s.weak)} resistance is low, so go a tier or two down if you keep dying.`
            : ""
        }`
      : "";
  }
  const said = money.own
    ? `Expect about ${s.fmtEx(money.low)}, going by your own sessions.`
    : `Expect somewhere from ${s.fmtRange(money.low, money.high)}. That is a guess from what strong players report, so time this one.`;
  const { goal } = s;
  if (!goal || goal.ex == null || goal.left <= 0) return said;
  if (s.errand && s.errand.left <= money.low)
    return `${said} That pays for everything on your list.`;
  const after = goal.left - money.low;
  if (after <= 0) return `${said} That pays for ${goal.goal.name}.`;
  const most = goal.left - money.high;
  return `${said} ${goal.goal.name} is ${s.fmtEx(goal.left)} away${
    most <= 0
      ? ", so a good night pays for it"
      : goal.hours
        ? `, ${sayHours(goal.hours)} of farming`
        : ""
  }.`;
}

const list = (w: string[]) =>
  w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w.at(-1)}`;
const cap = (t: string) => t && t[0].toUpperCase() + t.slice(1);
const lower = (t: string) => t && t[0].toLowerCase() + t.slice(1);
export const sayMins = (m: number) =>
  m < 60 || m % 60 ? `${m} min` : `${m / 60} hour${m === 60 ? "" : "s"}`;
