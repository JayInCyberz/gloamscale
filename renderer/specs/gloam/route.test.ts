import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { Piece, Start, trace, Way } from "@/web/gloam/bench";
import {
  CraftPlan,
  fromScratch,
  omenLine,
  onMiss,
  Route,
  sayWay,
  setCraftData,
} from "@/web/gloam/craft";
import { defaultGloam } from "@/web/gloam/build";
import { setTiers } from "@/web/gloam/tiers";

const data = (name: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
beforeAll(() => {
  setTiers(data("tiers"));
  setCraftData(data("craft"));
});
const ex = (n: number) => `${Math.round(n * 10) / 10} ex`;
const value = (mods: Piece[]) => mods.reduce((a, m) => a + m.v[0], 0);
const mod = (v: number): Piece => ({
  side: "p",
  group: `g${v}`,
  level: 1,
  v: [v, 0, 0, 0, 0],
});
const start: Start = { rarity: "rare", mods: [], itemLevel: 80 };
/** a coin toss worth 4 or nothing, then one that adds 6 half the time */
const way = (second: number): Way => {
  const toss =
    (v: number) =>
    (s: { mods: Piece[] }, dice: () => number): boolean => {
      s.mods.push(mod(dice() < 0.5 ? v : 0));
      return true;
    };
  return {
    steps: [
      { use: "Regal Orb", upTo: 1 },
      { use: "Exalted Orb", upTo: 1 },
    ],
    moves: [
      { at: 0, price: 1, run: toss(4) },
      { at: 1, price: second, run: toss(6) },
    ],
    most: 1 + second,
  };
};

describe("what to do when an orb misses", () => {
  it("goes on only from an item that can still get there", () => {
    const { branches, missed } = trace(way(5), start, value, 10, 4000, 40);
    // the first never reaches 10 alone; half of them can go on
    expect(branches[0].lands).toBe(0);
    expect(branches[0].goOn).toBeCloseTo(0.5, 1);
    expect(branches[0].from).toBe(4);
    expect(branches[0].later).toBeCloseTo(0.5, 1);
    expect(branches[0].cost).toBe(1);
    expect(missed.length).toBe(8);
    expect(missed.every((m) => value(m) < 10)).toBe(true);
  });
  it("gives up when going on costs more than it brings", () => {
    const { branches } = trace(way(30), start, value, 10, 4000, 40);
    expect(branches[0].goOn).toBe(0);
  });
  it("puts each branch in words", () => {
    const route: Route = {
      kind: "new",
      before: 0,
      branches: [
        { lands: 0, cost: 1, goOn: 0.5, from: 4.27, later: 0.5 },
        { lands: 0.5, cost: 5, goOn: 0, from: null, later: 0 },
      ],
      after: null,
      plain: null,
    };
    expect(onMiss(route, 0, ex)).toBe(
      "Go on with step 2 only if its fit is 4.2 or more, about 1 in 2 times. From there it works about 1 in 2 times. Otherwise start over on a new base.",
    );
    expect(onMiss(route, 1, ex)).toBe(
      "Start over on a new base. More orbs cost more than they gain.",
    );
  });
  it("says what an omen buys", () => {
    const plan = (chance: number, cost: number, worse: number): CraftPlan => ({
      steps: [],
      chance,
      cost,
      worse,
      most: cost,
    });
    expect(omenLine(plan(0.33, 5, 0), plan(0.17, 1, 0.3), ex)).toBe(
      "With the omen it works about 1 in 3 times, without it about 1 in 6. The omen adds 4 ex to the cost. Without it the item gets worse about 1 in 3 times, with it hardly ever.",
    );
  });
});

describe("a real base", () => {
  const PRICES: Record<string, number> = {
    "Orb of Transmutation": 0.05,
    "Orb of Augmentation": 0.05,
    "Regal Orb": 0.3,
    "Greater Regal Orb": 2,
    "Greater Exalted Orb": 6,
    "Chaos Orb": 15,
    "Preserved Collarbone": 4,
    "Omen of Dextral Necromancy": 6,
    "Omen of Sinistral Exaltation": 5,
    "Omen of Dextral Exaltation": 5,
    "Omen of Whittling": 60,
  };
  it("gives every step a branch, and shows omens and bones with odds", () => {
    const s = fromScratch(
      "Sapphire Ring",
      "Rings",
      80,
      "Left ring",
      defaultGloam(),
      (n) => PRICES[n] ?? null,
      1,
    )!;
    const { route, ways } = s;
    if (process.env.SHOW) {
      ways.forEach((w) => console.log(sayWay(w.steps), w.chance, w.total));
      ways[0].steps.forEach((_, i) =>
        console.log(i + 1, route!.branches[i], onMiss(route!, i, ex)),
      );
      if (route!.plain) console.log(omenLine(ways[0], route!.plain, ex));
    }
    expect(route!.branches).toHaveLength(ways[0].steps.length);
    // a magic ring is never finished, whatever lands on it
    expect(route!.branches[0].early).toBe(true);
    expect(route!.branches.at(-1)!.early).toBeUndefined();
    for (const b of route!.branches) {
      expect(b.lands).toBeGreaterThanOrEqual(0);
      expect(b.later).toBeLessThanOrEqual(1);
    }
    const all = ways.flatMap((w) => w.steps);
    expect(all.some((x) => x.omen)).toBe(true);
    expect(all.some((x) => /Collarbone/.test(x.use))).toBe(true);
  });
});
