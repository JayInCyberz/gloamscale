import { describe, expect, it } from "vitest";
import {
  errandOf,
  Goal,
  isOld,
  keepPace,
  move,
  progress,
  rateOf,
  sayHours,
  listedFor,
  sayStep,
} from "@/web/gloam/goals";

const H = 36e5;
const NOW = 1e12;
const goal = (id: string, amount: number, more: Partial<Goal> = {}): Goal => ({
  id,
  name: id,
  about: "",
  amount,
  coin: "exalted",
  at: NOW,
  ...more,
});
const ex = (g: Goal) => g.amount;
const you = { from: "you" as const, perHour: 50, ms: H };
const say = (n: number) => `${n} ex`;

describe("several goals as one errand", () => {
  const list = [
    goal("Goldrim", 1),
    goal("2 × Greater Storm Rune", 5),
    goal("Mageblood", 300),
  ];
  const errand = (have: number, n = 3) =>
    errandOf(progress(list.slice(0, n), have, ex, you), say);
  it("names the first, then the rest", () => {
    expect(errand(0)).toEqual({
      title: "Goldrim, the first on your list",
      why: "About 1 ex. Then Greater Storm Rune and Mageblood: about 306 ex for everything.",
      left: 306,
    });
    expect(errand(0, 1)).toBeNull();
  });
  it("names all you can pay for", () => {
    expect(errand(10)).toEqual({
      title: "2 things on your list, about 6 ex",
      why: "You have the money for Goldrim and Greater Storm Rune. Check that they are still for sale at that price first.",
      left: 296,
    });
    expect(errand(1)).toBeNull();
  });
});

describe("the tag on something you save up for", () => {
  const list = [
    goal("Goldrim", 0.6, { about: "Helmet" }),
    goal("2 × Greater Storm Rune", 5.4, { about: "Body armour rune" }),
    goal("Mageblood", 300, { coin: "divine" }),
  ];
  it("says where it goes and for how much", () => {
    expect(listedFor(list, ["Goldrim"])).toBe("Helmet, planned at 0.6 ex");
    expect(listedFor(list, ["Greater Storm Rune"])).toBe(
      "Body armour rune, planned at 5.4 ex",
    );
    expect(listedFor(list, ["Mageblood"])).toBe("Planned at 300 div");
    expect(listedFor(list, ["Felt Cap"])).toBeNull();
    const two = [
      goal("Uncut Support Gem (Level 3) + Greater Jeweller's Orb", 6),
    ];
    expect(listedFor(two, ["Greater Jeweller's Orb"])).toBe("Planned at 6 ex");
  });
});

describe("money goes to the goals in order", () => {
  it("fills the first, then the next", () => {
    const [a, b, c] = progress(
      [goal("a", 100), goal("b", 100), goal("c", 50)],
      150,
      ex,
      you,
    );
    expect([a.left, b.left, c.left]).toEqual([0, 50, 50]);
    expect([a.share, b.share, c.share]).toEqual([1, 0.5, 0]);
    // the wait for c has b's in it
    expect([a.hours!.to, b.hours!.to, c.hours!.to]).toEqual([0, 1, 2]);
  });
  it("skips one with no known price and keeps the money", () => {
    const [a, b] = progress(
      [goal("a", 1), goal("b", 100)],
      60,
      (g) => (g.id === "a" ? null : 100),
      you,
    );
    expect(a).toMatchObject({ ex: null, hours: null });
    expect(b.left).toBe(40);
  });
  it("never goes below nothing", () => {
    expect(progress([goal("a", 10)], -5, ex, you)[0].left).toBe(10);
  });
  it("gives no hours without a pace", () => {
    const none = { from: "none" as const, why: "nothing" as const };
    expect(progress([goal("a", 10)], 0, ex, none)[0].hours).toBeNull();
    expect(progress([goal("a", 10)], 10, ex, none)[0].hours!.to).toBe(0);
  });
});

describe("how fast you earn", () => {
  const farm = { name: "Breach", exPerHour: 100 };
  const pace = (ms: number, net: number, at = NOW) => ({
    at,
    ms,
    net,
    maps: 1,
  });
  it("weighs your sessions by their length", () => {
    expect(rateOf([pace(H, 100), pace(3 * H, 20)], farm, NOW)).toEqual({
      from: "you",
      perHour: 30,
      ms: 4 * H,
    });
  });
  it("wants 20 minutes before it believes them", () => {
    expect(rateOf([pace(H / 4, 500)], farm, NOW)).toEqual({
      from: "farm",
      name: "Breach",
      slow: 10,
      good: 100 * (1 / 3),
    });
  });
  it("forgets sessions older than two weeks", () => {
    expect(rateOf([pace(H, 9, NOW - 400 * H)], farm, NOW).from).toBe("farm");
  });
  it("says so when you lose money", () => {
    expect(rateOf([pace(H, -10)], farm, NOW)).toEqual({
      from: "none",
      why: "loss",
    });
    expect(rateOf([], null, NOW)).toEqual({ from: "none", why: "nothing" });
  });
  it("keeps the last 30 and drops the very short", () => {
    let list = keepPace([], pace(6e4, 1));
    expect(list).toEqual([]);
    for (let i = 0; i < 40; i++) list = keepPace(list, pace(H, i));
    expect(list).toHaveLength(30);
    expect(list.at(-1)!.net).toBe(39);
  });
});

describe("words", () => {
  it("rounds hours the way you'd say them", () => {
    const at = (from: number, to = from) => sayHours({ from, to });
    expect(at(0.3)).toBe("less than an hour");
    expect(at(1.1)).toBe("about 1 hour");
    expect(at(2.4)).toBe("about 2.5 hours");
    expect(at(0.4, 2)).toBe("up to 2 hours");
    expect(at(9.7, 24.6)).toBe("roughly 10 to 25 hours");
    expect(at(300)).toBe("more than 200 hours");
  });
  it("sums a goal up", () => {
    const [s] = progress([goal("a", 100)], 50, ex, you);
    expect(sayStep(s, say)).toBe(
      "50 ex to go of 100 ex, about 1 hour of farming.",
    );
    expect(sayStep({ ...s, left: 0 }, say)).toBe("You can pay for it now.");
  });
  it("calls a typed price old after two days, never a live one", () => {
    expect(isOld(goal("a", 1), NOW + 49 * H)).toBe(true);
    expect(isOld(goal("a", 1), NOW + 47 * H)).toBe(false);
    expect(isOld(goal("a", 1, { live: "a" }), NOW + 99 * H)).toBe(false);
  });
});

it("moves a goal and stays inside the list", () => {
  const list = [goal("a", 1), goal("b", 1)];
  expect(move(list, "b", -1).map((g) => g.id)).toEqual(["b", "a"]);
  expect(move(list, "a", -1)).toBe(list);
  expect(move(list, "zz", 1)).toBe(list);
});
