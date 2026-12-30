import { describe, expect, it } from "vitest";
import { keepIn, moved, ratesOf } from "@/web/gloam/rates";
import { inWanted, reached } from "@/web/gloam/alerts";
import type { ExchangeRow } from "@/web/background/Prices";

const row = (
  name: string,
  value: number,
  points: Array<number | null>,
): ExchangeRow => ({ name, value, points, volume: 100, change: 0 });
const flat = [0, 0, 0, 0, 0, 0, 0];

describe("currency rates", () => {
  // a week ago a chaos was 1/20 of a divine, now it is 1/16
  const rates = ratesOf([
    row("Chaos Orb", 1 / 16, [0, 5, 10, 15, 20, 20, 25]),
    row("Exalted Orb", 1 / 320, [0, 0, -5, -10, -15, null, -20]),
  ]);
  it("gives each pair now, yesterday and at the start of the week", () => {
    const [chaos, exalted, both] = rates;
    expect([chaos.from, chaos.to]).toEqual(["divine", "chaos"]);
    expect(chaos.now).toBeCloseTo(16);
    expect(chaos.week!.rate).toBeCloseTo(20);
    expect(chaos.week!.change).toBeCloseTo(-0.2);
    expect(chaos.day!.rate).toBeCloseTo(16.667, 2);
    expect(exalted.now).toBeCloseTo(320);
    expect(exalted.week!.rate).toBeCloseTo(256);
    // no price that day is not the same as no change
    expect(exalted.day).toBeNull();
    // both sides of it moved
    expect(both.now).toBeCloseTo(20);
    expect(both.week!.rate).toBeCloseTo(12.8);
    expect(both.days[5]).toBeNull();
  });
  it("says nothing without a price or a history", () => {
    expect(ratesOf([])).toEqual([]);
    expect(ratesOf([row("Chaos Orb", 0, flat)])).toEqual([]);
    const [only] = ratesOf([row("Chaos Orb", 1 / 16, [])]);
    expect(only.now).toBe(16);
    expect([only.day, only.week]).toEqual([null, null]);
    expect(keepIn([only])).toMatch("Too few days");
  });
  it("tells where savings kept their worth", () => {
    expect(keepIn(rates)).toMatch(
      "Exalted lost 20% against the divine in 6 days. Keep savings in chaos",
    );
    expect(
      keepIn(
        ratesOf([
          row("Chaos Orb", 0.06, flat),
          row("Exalted Orb", 0.003, flat),
        ]),
      ),
    ).toMatch("All three kept");
    expect(moved(0.002)).toBe("steady");
    expect(moved(-0.034)).toBe("−3.4%");
    expect(moved(0.25)).toBe("+25%");
  });
  it("can be watched with an alert, one divine in chaos", () => {
    const alert = {
      ns: "ITEM",
      name: "Divine Orb",
      when: "rises",
      amount: 18,
      currency: "chaos",
      hit: null,
    } as const;
    expect(reached(alert, 320, { chaos: 20, divine: 320 })).toBe(false);
    expect(reached(alert, 380, { chaos: 20, divine: 380 })).toBe(true);
    expect(inWanted(alert, 380, { chaos: 20, divine: 380 })!.amount).toBe(19);
  });
});
