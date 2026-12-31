import { describe, expect, it } from "vitest";
import { askFor, coinsOf, sayAsk } from "@/web/gloam/coins";
import { CHAOS, DIV, EX, marketsOf } from "@/web/gloam/flips";
import { salesOf } from "@/web/gloam/reward-prices";

type Row = [units: number, money: string, paid: number];
const hour = (...rows: Row[]) =>
  salesOf(
    marketsOf(
      {
        markets: (
          [
            [DIV, 100, EX, 30000],
            [CHAOS, 1000, EX, 20000],
            ...rows.map(([n, m, p]) => ["rune", n, m, p]),
          ] as Array<[string, number, string, number]>
        ).map(([a, va, b, vb]) => ({
          league: "Test",
          market_pair: [a, b] as [string, string],
          volume_traded: { [a]: va, [b]: vb },
        })),
      },
      "Test",
    ),
    { rune: "Rune" },
  );
// 2 ex for exalted, 4 ex for chaos, and one buyer in a hurry with a divine
const usual: Row[] = [
  [500, EX, 1000],
  [100, CHAOS, 20],
];
const day = [hour(...usual, [1, DIV, 1]), hour(...usual), hour(...usual)];

describe("which coin to ask for", () => {
  it("knows what one brings in each coin, and forgets the odd trade", () => {
    const list = coinsOf("Rune", day);
    expect(list.map((c) => c.coin)).toEqual(["chaos", "exalted"]);
    expect(list[0]).toMatchObject({ each: 0.2, ex: 4, perHour: 100 });
    expect(coinsOf("Rune", day.slice(0, 2))).toEqual([]);
    expect(coinsOf("Nothing", day)).toEqual([]);
  });
  it("asks whole coins, and never for more than the stack", () => {
    const list = coinsOf("Rune", day);
    const ask = askFor(list, 18)!;
    expect(ask.more).toBeCloseTo(1);
    expect(ask.deal).toEqual({ give: 15, get: 3 });
    expect(sayAsk(ask, 18)).toBe(
      "Ask 3 chaos for 15 of them, 2 times what exalted brings",
    );
    const few = askFor(list, 3)!;
    expect(few.deal).toBeNull();
    expect(sayAsk(few, 3)).toBe(
      "Chaos pays 2 times what exalted brings, from 5 of them on",
    );
    for (let n = 1; n < 200; n++) {
      const d = askFor(list, n)!.deal;
      if (d) expect(d.give).toBeLessThanOrEqual(n);
    }
  });
  it("stays quiet when the usual coin is as good", () => {
    const h = hour([500, EX, 1000], [100, CHAOS, 10.5]);
    const ask = askFor(coinsOf("Rune", [h, h, h]), 40)!;
    expect(ask.more).toBe(0);
    expect(ask.best.coin).toBe("exalted");
  });
});
