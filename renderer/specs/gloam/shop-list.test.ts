import { costOf } from "@/web/gloam/suggest";
import { describe, expect, it } from "vitest";
import type { CoinPrice } from "@/web/gloam/coins";
import { leftToBuy, needsOf, payFor } from "@/web/gloam/shop-list";
import { uncutFor } from "@/web/gloam/spirit-gems";

const way = (coin: string, each: number, coinEx: number): CoinPrice =>
  ({ coin, each, ex: each * coinEx, perHour: 100 }) as CoinPrice;

describe("shopping list", () => {
  it("counts the orb that makes the socket", () => {
    const rune = { buy: "Greater Storm Rune", also: "Artificer's Orb" };
    expect(needsOf([rune, rune])).toEqual([
      { name: "Greater Storm Rune", count: 2 },
      { name: "Artificer's Orb", count: 2 },
    ]);
    const ex = (name: string) => (name === rune.buy ? 1.5 : 1.2);
    expect(costOf(rune, ex)).toBeCloseTo(2.7);
    expect(costOf({ buy: rune.buy, count: 3 }, ex)).toBeCloseTo(4.5);
    expect(costOf(rune, () => null)).toBeNull();
  });
  it("adds up the same thing for several pieces", () => {
    expect(
      needsOf([
        { buy: "Greater Glacial Rune" },
        { buy: "Greater Glacial Rune", count: 2 },
        { buy: undefined },
        { buy: "Greater Storm Rune" },
      ]),
    ).toEqual([
      { name: "Greater Glacial Rune", count: 3 },
      { name: "Greater Storm Rune", count: 1 },
    ]);
  });
  it("pays in the coin that costs least, in whole coins", () => {
    // 0.44 exalted each, or eight for a chaos of 21
    const list = [way("chaos", 0.125, 21), way("exalted", 0.44, 1)];
    expect(payFor(list, 3)).toMatchObject({
      coin: "exalted",
      coins: 2,
      gets: 4,
      ex: 2,
      worse: { coin: "chaos", times: 21 / 8 / 0.44 },
    });
    // a whole divine for one is no bargain either
    expect(payFor([way("exalted", 5, 1)], 2)).toEqual({
      coin: "exalted",
      coins: 10,
      gets: 2,
      ex: 10,
    });
    expect(payFor([], 1)).toBeNull();
  });
  it("knows which skills come from a Spirit gem", () => {
    expect(uncutFor("Ghost Dance", 19)).toBe("Uncut Spirit Gem (Level 19)");
    expect(uncutFor("Blade of Night", 19)).toBe("Uncut Skill Gem (Level 19)");
  });

  it("leaves out what the stash has", () => {
    const needs = [
      { name: "Greater Storm Rune", count: 3 },
      { name: "Greater Desert Rune", count: 1 },
    ];
    const held = new Map([["Greater Storm Rune", 5]]);
    expect(leftToBuy(needs, held)).toEqual([
      { name: "Greater Storm Rune", count: 0, have: 3 },
      { name: "Greater Desert Rune", count: 1, have: 0 },
    ]);
  });
});
