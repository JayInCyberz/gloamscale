import { describe, expect, it } from "vitest";
import { rankFarms } from "@/web/gloam/farms";
import type { Bid } from "@/web/gloam/gains";
import {
  AIMS,
  isOn,
  mapPace,
  PlanInput,
  planTonight,
  runeTrip,
  TIMES,
} from "@/web/gloam/plan";
import type { Suggestion } from "@/web/gloam/suggest";
import { advise } from "@/web/gloam/xp";

const now = Date.parse("2026-12-30T20:00:00Z");
const EACH: Record<string, number> = { exalted: 1, chaos: 12, divine: 300 };
const res = { cold: 75, chaos: 0, lightning: 75, fire: 75 };
function input(more: Partial<PlanInput> = {}, budgetEx = 20): PlanInput {
  const tier = more.tier ?? 11;
  return {
    aim: "money",
    mins: 120,
    level: 76,
    tier,
    farms: rankFarms({ tier, res, budgetEx, toEx: (n, c) => n * EACH[c] }),
    xp: advise(76, tier),
    weak: ["cold", "chaos"],
    due: [],
    checked: { count: 0, ex: 0 },
    falling: [],
    flips: [],
    held: [],
    bids: [],
    next: null,
    goal: null,
    have: 0,
    rate: { from: "farm", name: "x", slow: 1, good: 2 },
    paces: [],
    now,
    divine: 300,
    fmtEx: (ex) => `${Math.round(ex)} ex`,
    fmtRange: (a, b) => `${Math.round(a)} to ${Math.round(b)} ex`,
    ...more,
  };
}
const bid = (
  name: string,
  ex: number,
  damage: number,
  survival: number,
): Bid => ({
  id: name,
  slot: "Boots",
  name,
  price: `${ex} exalted`,
  ex,
  gain: { damage, survival },
  about: "",
});
const goal = (left: number, ex = 100) => ({
  goal: {
    id: "g",
    name: "Dire Edge",
    about: "",
    amount: ex,
    coin: "exalted" as const,
    at: now,
  },
  ex,
  share: 1 - left / ex,
  left,
  hours: { from: 1, to: 3 },
});
const step = (s: PlanInput, id: string) =>
  planTonight(s).steps.find((x) => x.id === id);
const busy: Partial<PlanInput> = {
  due: [{ name: "Doom Ring", nudge: { text: "Unsold 3 days. Try 5 chaos" } }],
  checked: { count: 30, ex: 400 },
  falling: [{ name: "Vaal Orb", ex: 60 }],
  bids: [bid("Dusk Tread", 5, 0.01, 0.05)],
  have: 50,
};

describe("tonight's plan", () => {
  it("fits the time, whatever you pick", () => {
    for (const mins of TIMES)
      for (const { id: aim } of AIMS)
        for (const more of [{}, busy])
          for (const tier of [0, 1, 11, 15]) {
            const { steps } = planTonight(input({ ...more, mins, aim, tier }));
            expect(steps.reduce((a, s) => a + s.mins, 0)).toBe(mins);
            const run = steps.find((s) => s.id === "run")!;
            expect(run.mins).toBeGreaterThanOrEqual(mins / 2 - 1);
            for (const s of steps)
              expect(`${s.title} ${s.why}`).not.toMatch(
                /undefined|NaN|null|\.\.| {2}/,
              );
          }
  });
  it("sells first, then buys, then runs", () => {
    const { steps } = planTonight(input({ ...busy, aim: "upgrade" }));
    expect(steps.map((s) => s.id)).toEqual(["sell", "buy", "run", "after"]);
    expect(steps[0].why).toContain("Doom Ring: unsold 3 days");
  });
  it("buys the runes of the first steps in one trip", () => {
    const rune = (buy: string, from: number, more: object = {}) => ({
      id: `rune-Gloves-${from}`,
      title: "",
      buy,
      gains: [{ el: "lightning", from, to: from + 18 }],
      ...more,
    });
    const steps = [
      rune("Storm", 2, { also: "Artificer's Orb" }),
      rune("Storm", 20),
      { id: "gem", gains: [] },
      rune("Ice", 1),
    ] as unknown as Suggestion[];
    const ex = (n: string) => (n === "Storm" ? 2 : 1);
    const trip = runeTrip(steps, ex, (n) => `${n} ex`);
    expect(trip).toEqual({
      steps: 2,
      title: "Runes for your first 2 steps, about 5 ex in all",
      brings: "",
      why: "2 × Storm and Artificer's Orb. Lightning 2% to 38%.",
    });
    expect(runeTrip(steps.slice(1), ex, String)).toBeNull();
    const hot = { ...rune("Storm", 0, { more: 0.5 }), gains: [] };
    const lives = { "rune-Gloves-2": 0.1, "rune-Gloves-20": 0.1 };
    const both = [hot, ...steps] as unknown as Suggestion[];
    expect(runeTrip(both, ex, String, lives)?.why).toBe(
      "3 × Storm and Artificer's Orb. Together about +50% damage and +21% survival. Lightning 2% to 38%.",
    );
  });
  it("leaves out selling when there is nothing to sell", () => {
    expect(step(input(), "sell")).toBeUndefined();
    expect(step(input({ checked: { count: 3, ex: 2 } }), "sell")).toBe(
      undefined,
    );
  });
  it("only runs what you can do now", () => {
    const run = step(input(), "run")!;
    const open = input().farms.filter((f) => !f.blockers.length);
    expect(open.map((f) => f.farm.name)).toContain(run.title);
  });
  it("skips a farm that a short evening can't pay for", () => {
    const rich = { tier: 15 };
    const long = step(input({ ...rich, mins: 240 }, 9000), "run")!;
    const short = step(input({ ...rich, mins: 30 }, 9000), "run")!;
    expect(long.title).toBe("Breach in city maps, for catalysts");
    expect(short.title).not.toBe(long.title);
  });
  it("never offers what you can't pay for", () => {
    const bids = [bid("Dear", 60, 0.2, 0.2), bid("Cheap", 5, 0.01, 0.02)];
    const s = input({ aim: "upgrade", bids, have: 50 });
    expect(step(s, "buy")!.title).toBe("Cheap");
  });
  it("buys survival for XP, and the goal once it is paid for", () => {
    const bids = [bid("Sharp", 5, 0.3, 0), bid("Tough", 5, 0, 0.04)];
    expect(step(input({ aim: "xp", bids, have: 50 }), "buy")!.title).toBe(
      "Tough",
    );
    expect(
      step(input({ aim: "upgrade", bids, have: 150, goal: goal(0) }), "buy")!
        .title,
    ).toBe("Dire Edge");
  });
  it("uses your own pace and income once you timed some maps", () => {
    const paces = [{ at: now, ms: 40 * 6e4, net: 80, maps: 10 }];
    expect(mapPace(paces, now)).toEqual({ mins: 4, own: true });
    expect(mapPace([], now).own).toBe(false);
    const s = input({
      paces,
      rate: { from: "you", perHour: 120, ms: 40 * 6e4 },
      goal: goal(50),
    });
    const { steps, expect: said } = planTonight(s);
    expect(steps.find((x) => x.id === "run")!.why).toContain("at your pace");
    expect(said).toContain("your own sessions");
    expect(said).toContain("That pays for Dire Edge");
  });
  it("promises no income when your sessions lost money", () => {
    const s = input({ rate: { from: "none", why: "loss" } });
    expect(planTonight(s).expect).toBe("");
  });
  it("ends by the next day", () => {
    const p = { aim: "xp" as const, mins: 60, at: now, done: [] };
    expect(isOn(p, now + 36e5)).toBe(true);
    expect(isOn(p, now + 13 * 36e5)).toBe(false);
    expect(isOn(null, now)).toBe(false);
  });
});

describe("orders and pieces", () => {
  const flip = {
    name: "Greater Rune",
    n: 4,
    pay: 8,
    buy: "exalted",
    get: 1,
    sell: "chaos",
    least: 3,
  };
  it("puts one exchange order in, not on an evening for XP", () => {
    const s = input({ flips: [flip, { ...flip, name: "Other" }] });
    const got = step(s, "order")!;
    expect(got.title).toBe("4 × Greater Rune for 8 exalted");
    expect(got.why).toContain("for 1 chaos");
    expect(got.why).toContain("One more like it");
    expect(step({ ...s, aim: "xp" }, "order")).toBeUndefined();
    expect(step(input(), "order")).toBeUndefined();
  });
  it("reminds you of what you bought to sell on", () => {
    const got = step(
      input({ held: [{ name: "Greater Rune", n: 4 }] }),
      "sell",
    )!;
    expect(got.title).toBe("Sell your Greater Rune");
    expect(got.why).toContain("4 × Greater Rune from your flips are");
  });
  it("names a piece to buy after a fix that costs nothing", () => {
    const fix = {
      title: "Get 35 Strength",
      why: "It is off.",
      gains: [],
    } as never;
    const piece = {
      title: "New boots",
      why: "Weak.",
      want: {},
      gains: [{ el: "cold", from: 2, to: 30 }],
    } as never;
    const s = input({ aim: "upgrade", next: fix, piece });
    const ids = planTonight(s).steps.map((x) => `${x.id} ${x.verb}`);
    expect(ids).toContain("fix Fix");
    expect(ids).toContain("buy Buy");
    expect(step(s, "buy")!.title).toBe("New boots");
    expect(step(s, "buy")!.why).toContain("Cold 2% to 30%. Weak.");
  });
  it("says what the money of the evening is for after a small purchase", () => {
    const piece = {
      title: "New boots",
      why: "Weak.",
      want: {},
      gains: [],
    } as never;
    const trip = { steps: 3, title: "Runes", why: "Three.", brings: "" };
    const s = input({ aim: "upgrade", trip, gear: piece } as never);
    expect(step(s, "buy")!.title).toBe("Runes");
    expect(planTonight(s).steps.at(-1)).toMatchObject({
      id: "next",
      title: "New boots",
      mins: 0,
    });
    expect(
      step(input({ aim: "currency", trip, gear: piece } as never), "next"),
    ).toBeUndefined();
  });
  it("never opens a sentence with a stray None", () => {
    for (const f of input().farms) expect(f.farm.tablets).not.toMatch(/^None/);
  });
});
