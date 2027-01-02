import { describe, expect, it } from "vitest";
import {
  booksOf,
  byName,
  cost,
  Craft,
  overPlan,
  profit,
  Result,
  sayBooks,
  use,
  Used,
  NEW_BASE,
  orbsIn,
  orbsOf,
} from "@/web/gloam/craft-log";

const craft = (
  name: string,
  start: number,
  orbs: number,
  end: [Result, number] | null,
  more: Partial<Craft> = {},
): Craft => ({
  id: `${name}${Math.random()}`,
  at: 0,
  league: "",
  name,
  start,
  used: orbs ? [{ name: "Exalted Orb", count: orbs, ex: orbs }] : [],
  end: end && { how: end[0], ex: end[1], at: 1 },
  ...more,
});

describe("counting orbs", () => {
  it("locks in the price of the moment", () => {
    let u: Used[] = [];
    u = use(u, "Chaos Orb", 1, 10);
    u = use(u, "Chaos Orb", 1, 14);
    expect(u).toEqual([{ name: "Chaos Orb", count: 2, ex: 24 }]);
    u = use(u, "Chaos Orb", -1, 99);
    expect(u).toEqual([{ name: "Chaos Orb", count: 1, ex: 12 }]);
    expect(use(u, "Chaos Orb", -1, 1)).toEqual([]);
    expect(use([], "Chaos Orb", -1, 1)).toEqual([]);
  });
  it("remembers the ones without a price", () => {
    let u = use(use([], "Odd Omen", 1, null), "Odd Omen", 1, 4);
    expect(u).toEqual([{ name: "Odd Omen", count: 2, ex: 4, blind: 1 }]);
    u = use(u, "Odd Omen", -1, null);
    expect(u).toEqual([{ name: "Odd Omen", count: 1, ex: 4 }]);
  });
});

describe("the books", () => {
  const fmt = (n: number) => `${n} ex`;
  it("counts the failed ones and the bases", () => {
    const list = [
      craft("Ring", 1, 4, ["sold", 20]),
      craft("Ring", 1, 4, ["failed", 0]),
      craft("Boots", 2, 8, ["kept", 5]),
      craft("Boots", 2, 3, null),
    ];
    const b = booksOf(list);
    expect(b).toMatchObject({ done: 3, sold: 1, kept: 1, failed: 1, open: 1 });
    expect(b).toMatchObject({ spent: 20, back: 25, net: 5, keptEx: 5 });
    expect(sayBooks(b, fmt)).toBe(
      "Up 5 ex after 3 finished crafts. Too few to say if it pays.",
    );
    expect(byName(list)).toEqual([
      { name: "Ring", n: 2, net: 10 },
      { name: "Boots", n: 1, net: -5 },
    ]);
  });
  it("gives a verdict after five", () => {
    const five = (ex: number) =>
      booksOf(Array.from({ length: 5 }, () => craft("R", 0, 10, ["sold", ex])));
    expect(sayBooks(five(20), fmt)).toMatch(/Crafting pays for you/);
    expect(sayBooks(five(2), fmt)).toMatch(/Down 40 ex.*costs you more/);
    expect(sayBooks(five(10), fmt)).toMatch(/About even/);
  });
  it("copes with an open one", () => {
    const c = craft("R", 1, 2, null, { planned: 10 });
    expect([cost(c), profit(c), overPlan(c)]).toEqual([3, null, null]);
    expect(overPlan({ ...c, end: { how: "failed", ex: 0, at: 1 } })).toBe(
      "under",
    );
  });
});

it("offers the orbs of the plan, in order, and a new base", () => {
  const orbs = orbsIn([
    { use: "Regal Orb" },
    { use: "Exalted Orb", omen: "Omen of Dextral Exaltation" },
    { use: "Exalted Orb" },
  ]);
  const c = craft("Ruby Ring", 1, 0, null, { orbs });
  expect(orbsOf(c)).toEqual([
    "Regal Orb",
    "Exalted Orb",
    "Omen of Dextral Exaltation",
    NEW_BASE,
  ]);
  expect(orbsOf(craft("Ruby Ring", 1, 0, null))).toContain("Chaos Orb");
});
