import { beforeAll, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { lifted, MASTER, wayTo } from "@/web/gloam/masterwork";
import { sayBuy } from "@/web/gloam/rune-swaps";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const PRICES: Record<string, number> = {
  "Lesser Desert Rune": 1,
  "Desert Rune": 7,
  "Greater Desert Rune": 2,
  "Perfect Desert Rune": 650,
  [MASTER]: 160,
  "Perfect Iron Rune": 100,
  "Greater Iron Rune": 3,
};
const priceOf = (n: string) => PRICES[n] ?? null;

it("lifts a rune by one size, and only those that have sizes", () => {
  expect(lifted("Lesser Desert Rune")).toBe("Desert Rune");
  expect(lifted("Desert Rune")).toBe("Greater Desert Rune");
  expect(lifted("Greater Desert Rune")).toBe("Perfect Desert Rune");
  expect(lifted("Perfect Desert Rune")).toBeNull();
  expect(lifted("Rune of Renown")).toBeNull();
  expect(lifted(MASTER)).toBeNull();
  expect(lifted("None")).toBeNull();
});
it("finds the cheapest way to a rune", () => {
  expect(wayTo("Perfect Desert Rune", priceOf)).toEqual({
    ex: 162,
    buy: ["Greater Desert Rune", MASTER],
  });
  // ready made is cheaper here
  expect(wayTo("Perfect Iron Rune", priceOf)).toEqual({ ex: 100 });
  expect(wayTo("Greater Desert Rune", priceOf)).toEqual({ ex: 2 });
  expect(wayTo("Rune of Renown", priceOf)).toBeNull();
});
it("says what to buy", () => {
  const r = { rune: "", does: "", gain: { damage: 0, survival: 0 }, ex: 0 };
  expect(sayBuy({ ...r, buy: ["Greater Desert Rune", MASTER] })).toBe(
    "a Greater Desert Rune first, then a Masterwork Rune on it: cheaper than ready made",
  );
  expect(
    sayBuy({
      ...r,
      buy: [MASTER],
      lifts: { rune: "Greater Desert Rune", at: 2 },
    }),
  ).toContain("on the Greater Desert Rune it has");
});
