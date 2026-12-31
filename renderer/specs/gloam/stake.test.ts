import { describe, expect, it } from "vitest";
import type { PriceInfo } from "@/web/gloam/build";
import { type Deal, dealBooks, recordRisk, sayDeals } from "@/web/gloam/deals";
import type { Flip } from "@/web/gloam/flips";
import { GOLD } from "@/web/gloam/gold";
import { itemRisks, judge, levelOf, mostFor } from "@/web/gloam/risk";
import {
  bestRound,
  flipRisks,
  LEAST_EX,
  moneyFor,
  roundOf,
  rowsOf,
} from "@/web/gloam/stake";
import names from "../../public/data/gloam/exchange-names.json";

const each = { exalted: 1, chaos: 5, divine: 110 };
const flip = (more: Partial<Flip> = {}): Flip => ({
  id: "x",
  name: "Orb of Annulment",
  buy: "exalted",
  sell: "chaos",
  buyAt: 10,
  sellAt: 3.4,
  back: 5,
  profit: 0.7,
  worst: 0.5,
  units: 1000,
  held: 4,
  of: 4,
  drift: 0,
  ...more,
});
const steady = { call: "either" } as never;

describe("how much to put in", () => {
  it("never puts more than a quarter in one, or half in all", () => {
    expect(mostFor("low", { free: 400, tied: 0 })).toBe(100);
    expect(mostFor("some", { free: 400, tied: 0 })).toBe(48);
    expect(mostFor("high", { free: 400, tied: 0 })).toBe(0);
    expect(mostFor("low", { free: 240, tied: 160 })).toBe(40);
    expect(mostFor("low", { free: 160, tied: 240 })).toBe(0);
    expect(mostFor("low", { free: 10, tied: 190 })).toBe(0);
    // too little for a quarter to buy anything
    expect(mostFor("low", { free: 60, tied: 0 })).toBe(30);
  });
  it("counts in whole coins", () => {
    // one sells for 3.4 chaos, so only 3 arrive
    expect(roundOf(flip(), 1, each)).toMatchObject({
      pay: 10,
      get: 3,
      gain: 5,
    });
    expect(roundOf(flip(), 5, each)).toMatchObject({
      pay: 50,
      get: 17,
      back: 85,
      gain: 35,
    });
  });
  it("counts the gold of all three steps", () => {
    const r = roundOf(flip(), 5, each);
    expect(r.gold).toBe(5 * 1000 + 17 * 160 + 85 * 120);
    expect(r.more).toBe(false);
    expect(roundOf(flip({ name: "Something new" }), 5, each).more).toBe(true);
  });
  it("stays within the money, the gold and a small part of the market", () => {
    for (const most of [5, 10, 25, 60, 200, 5000]) {
      const r = bestRound(flip(), most, null, each);
      if (!r) continue;
      expect(r.cost).toBeLessThanOrEqual(most);
      expect(r.least).toBeGreaterThanOrEqual(LEAST_EX);
      expect(r.n).toBeLessThanOrEqual(50);
    }
    expect(bestRound(flip(), 5, null, each)).toBeNull();
    const poor = bestRound(flip(), 5000, 20_000, each)!;
    expect(poor.gold).toBeLessThanOrEqual(20_000);
  });
  it("stays off the edge of a whole coin", () => {
    // one sells for just over a divine; a little less and it brings nothing
    const edge = flip({
      buy: "chaos",
      sell: "divine",
      buyAt: 12,
      sellAt: 1.02,
      back: 22,
      profit: 0.87,
      worst: 0.8,
    });
    expect(roundOf(edge, 1, each).gain).toBeGreaterThan(0);
    expect(roundOf(edge, 1, each).least).toBeLessThan(0);
    expect(bestRound(edge, 61, null, each)).toBeNull();
  });
  it("says why one is not for you", () => {
    const row = (f: Flip, free: number, gold: number | null = null) =>
      rowsOf([f], { free, tied: 0, gold }, each, () => steady, null)[0];
    expect(row(flip(), 200).stake).toBeTruthy();
    expect(row(flip(), 15).not).toContain("One alone");
    expect(row(flip(), 400, 100).not).toContain("gold");
    expect(row(flip({ worst: -0.1 }), 400).not).toContain("Too risky");
  });
  it("says from how much money on one is for you", () => {
    const purse = { free: 15, tied: 0, gold: null };
    const from = (f: Flip) =>
      moneyFor(rowsOf([f], purse, each, () => steady, null)[0], purse, each);
    const need = from(flip())!;
    expect(need).toBeGreaterThan(15);
    // several of them, since one alone loses too much to whole coins
    expect(need).toBeLessThan(100);
    const now = { free: need, tied: 0, gold: null };
    expect(
      rowsOf([flip()], now, each, () => steady, null)[0].stake,
    ).toBeTruthy();
    expect(from(flip({ worst: -0.1, drift: -0.3 }))).toBeNull();
  });
  it("doesn't add to what you still have to sell", () => {
    const [r] = rowsOf(
      [flip()],
      { free: 400, tied: 50, gold: null },
      each,
      () => steady,
      null,
      new Set(["Orb of Annulment"]),
    );
    expect(r).toMatchObject({ stake: null });
    expect(r.not).toContain("You still have some");
  });
  it("knows the fees by the names the feed uses", () => {
    const known = new Set(Object.values(names as Record<string, string>));
    for (const n of Object.keys(GOLD)) expect(known, n).toContain(n);
  });
});

describe("what can go wrong", () => {
  it("is little when the gap held all the time", () => {
    expect(levelOf(flipRisks(flip(), steady))).toBe("low");
  });
  it("is more with gaps, falling prices and few trades", () => {
    const of = (more: Partial<Flip>, trend = steady) =>
      levelOf(flipRisks(flip(more), trend));
    expect(of({ held: 3 })).toBe("some");
    expect(of({ held: 2, worst: -0.02 })).toBe("high");
    expect(of({ drift: -0.08, worst: 0.1 })).toBe("some");
    expect(of({ drift: -0.08, worst: 0.1, held: 3 })).toBe("high");
    expect(of({ units: 20 })).toBe("some");
    // what fell behind did as well as the rest, what ran far ahead did not
    expect(of({}, { call: "sell", ahead: -0.4 } as never)).toBe("low");
    expect(of({}, { call: "hold", ahead: 0.2 } as never)).toBe("low");
    expect(of({}, { call: "hold", ahead: 0.4 } as never)).toBe("some");
    // a fall that is small next to the gap is no reason to stay away
    expect(of({ drift: -0.08, worst: 0.6 })).toBe("low");
  });
  it("warns of items others passed on", () => {
    const info = { list: 10, quick: 8, trust: "good", count: 8 } as PriceInfo;
    const base = { ask: 4, info, corrupted: false, market: 60, age: 0.5 };
    expect(itemRisks(base)).toEqual([]);
    expect(itemRisks({ ...base, age: 9 })[0].text).toContain("9 hours");
    expect(levelOf(itemRisks({ ...base, age: 9, corrupted: true }))).toBe(
      "high",
    );
    expect(judge(4, info)).toMatchObject({ call: "bargain", least: 4 });
  });
});

describe("your deals", () => {
  const deal = (
    ex: number,
    hope: number,
    back: number | null,
    i = 0,
  ): Deal => ({
    id: `${i}`,
    at: i,
    league: "",
    kind: "exchange",
    name: "Orb",
    n: 1,
    ex,
    hope,
    end: back == null ? null : { ex: back, at: i },
  });
  it("adds them up", () => {
    const b = dealBooks([deal(10, 12, 13), deal(10, 12, 8), deal(5, 6, null)]);
    expect(b).toEqual({ done: 2, won: 1, net: 1, open: 1, tied: 5 });
    expect(sayDeals(b, (x) => `${x} ex`)).toBe(
      "Up 1 ex after 2 finished deals, 1 of them with a profit. Too few to say if it pays.",
    );
  });
  it("warns once your own record is bad", () => {
    const five = (back: number) =>
      Array.from({ length: 5 }, (_, i) => deal(10, 14, back, i));
    expect(recordRisk(five(9), "exchange")?.weight).toBe(2);
    expect(recordRisk(five(11), "exchange")?.weight).toBe(1);
    expect(recordRisk(five(13), "exchange")).toBeNull();
    expect(recordRisk(five(9).slice(1), "exchange")).toBeNull();
    expect(recordRisk(five(9), "item")).toBeNull();
  });
});
