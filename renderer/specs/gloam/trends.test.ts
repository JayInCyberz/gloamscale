import { describe, expect, it } from "vitest";
import {
  divineHours,
  driftOf,
  savings,
  sayTrend,
  trendOf,
  trendsOf,
} from "@/web/gloam/trends";

const falls = [0, -5, -9, -14, -18, -22, -27];
const rises = [0, 2, 5, 8, 12, 16, 20];
describe("sell first or hold", () => {
  it("sells what falls behind", () => {
    const t = trendOf(falls);
    expect(t.call).toBe("sell");
    expect(t.why).toMatch(/^It fell 15% in three days, and most things stood/);
  });
  it("holds what runs ahead", () => {
    expect(trendOf(rises).call).toBe("hold");
  });
  it("goes by the others, not by the price alone", () => {
    const up = { three: 0.25, least: 0 };
    expect(trendOf(rises, 50, up).call).toBe("sell");
    expect(trendOf(falls, 50, { three: -0.15, least: 0 }).call).toBe("either");
  });
  it("won't call what is hardly traded or half known", () => {
    expect(trendOf(falls, 0.1).call).toBe("unsure");
    expect(trendOf(falls, 40, { three: 0, least: 50 }).call).toBe("unsure");
    expect(trendOf([null, null, null, null, 0, 1, 2]).call).toBe("unsure");
    expect(trendOf([0, 1, 2, 3, 4, 5, null]).call).toBe("unsure");
    expect(trendOf([]).call).toBe("unsure");
  });
  it("skips a day without a price", () => {
    expect(trendOf([0, -5, -9, null, -18, -22, -27]).call).toBe("sell");
  });
  it("takes the middle move of the well-traded", () => {
    const flat = [0, 0, 0, 0, 0, 0, 0];
    const rows = [
      { name: "a", points: rises, volume: 900 },
      { name: "b", points: rises, volume: 800 },
      { name: "c", points: flat, volume: 700 },
      { name: "d", points: falls, volume: 2 },
      { name: "e", points: falls, volume: 1 },
    ];
    expect(driftOf(rows).least).toBe(700);
    expect(driftOf(rows).three).toBeCloseTo(1.2 / 1.08 - 1, 5);
    const t = trendsOf(rows);
    expect(["a", "c", "d"].map((n) => t.get(n)!.call)).toEqual([
      "either",
      "sell",
      "unsure",
    ]);
    expect(driftOf([])).toEqual({ three: 0, least: 0.5 });
  });
});
it("warns when exalted loses its worth", () => {
  expect(savings(trendOf([0, -1, -2, -4, -5, -7, -8.5]))).toMatch(
    /lost 5% against the divine/,
  );
  expect(savings(trendOf([0, 0, 0, 0, 0, 0, 0]))).toBeNull();
});
it("names the hours a divine is cheap in the player's own clock", () => {
  const t = divineHours(Date.UTC(2026, 11, 31, 12), "America/New_York");
  expect(t.replace(/\u202f/g, " ")).toMatch(
    /between 11:00 AM and 6:00 PM than between 1:00 AM and 8:00 AM/,
  );
  it("says it in one line for a stack in your hands", () => {
    expect(sayTrend(trendOf(rises))).toMatch(
      /^Hold: it rose \d+% in three days, and most things /,
    );
    expect(sayTrend(trendOf([]))).toBe("");
    expect(sayTrend(undefined)).toBe("");
  });
});
