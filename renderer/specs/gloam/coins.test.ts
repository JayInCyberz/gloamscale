import { describe, expect, it } from "vitest";
import {
  askFor,
  coinsOf,
  liftRows,
  type Lifts,
  liftsFrom,
  sayAsk,
} from "@/web/gloam/coins";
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

describe("drops that bring more in chaos", () => {
  const T = 1e12;
  const row = (value: number, name = "Rune") => ({
    name,
    value,
    volume: 10,
    change: 0,
    points: [],
  });
  const lift = (value: number, hours = day, old?: Lifts, at = T) =>
    liftsFrom([row(value), row(1, "Other")], 300, hours, old, "Test", at);
  it("counts them at that, when it is clearly more", () => {
    // 2 exalted on average, 4 in chaos
    const l = lift(2 / 300);
    expect(l.by).toEqual({ Rune: { ex: 4, at: T } });
    const [rune, other] = liftRows(
      [row(2 / 300), row(1, "Other")],
      300,
      l,
      "Test",
      T,
    );
    expect(rune.value * 300).toBeCloseTo(4);
    expect(rune.inChaos).toBe(true);
    expect(other.inChaos).toBeUndefined();
    expect(lift(3.8 / 300).by).toEqual({});
  });
  it("leaves out what takes a big stack for one chaos", () => {
    const cheap = Array.from({ length: 3 }, () =>
      hour([500, EX, 100], [100, CHAOS, 5]),
    );
    expect(lift(0.2 / 300, cheap).by).toEqual({});
  });
  it("leaves out what hardly anyone buys with chaos", () => {
    const thin = Array.from({ length: 3 }, () =>
      hour([500, EX, 1000], [10, CHAOS, 2]),
    );
    expect(coinsOf("Rune", thin)[0].coin).toBe("chaos");
    expect(lift(2 / 300, thin).by).toEqual({});
  });
  it("keeps one for half a day after the buyers left, in its league", () => {
    const old = lift(2 / 300);
    const later = T + 6 * 36e5;
    expect(lift(2 / 300, [], old, later).by).toEqual(old.by);
    expect(lift(2 / 300, [], old, T + 13 * 36e5).by).toEqual({});
    const rows = [row(2 / 300)];
    expect(liftRows(rows, 300, old, "Other league", later)).toBe(rows);
    // a price that rose past it wins
    expect(liftRows([row(1)], 300, old, "Test", later)[0].value).toBe(1);
  });
});
