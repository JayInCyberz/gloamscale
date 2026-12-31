import { describe, expect, it } from "vitest";
import { JEWEL_ROWS } from "@/web/gloam/jewel-data";
import type { JewelRow } from "@/web/gloam/jewel-gains";
import {
  bestOf,
  MIDDLE,
  nextOrb,
  oddsOf,
  orbBrings,
} from "@/web/gloam/jewel-odds";

const pool = (side: "p" | "s") =>
  JEWEL_ROWS.filter(([s, on]) => s === side && on.includes("Emerald"));
const row = (side: "p" | "s", at: number, damage: number): JewelRow => ({
  side,
  bases: ["Emerald"],
  line: pool(side)[at][3],
  gain: { damage, survival: 0 } as JewelRow["gain"],
});
const price = { small: 0.1, big: 1.3 };

describe("rolling a jewel yourself", () => {
  const rows = [row("p", 0, 0.05), row("p", 1, 0.03), row("s", 0, 0.04)];
  it("knows a perfect one", () => {
    expect(bestOf(rows, "Emerald")).toBeCloseTo(0.12 * MIDDLE);
  });
  it("counts how often one good prefix lands", () => {
    // one of two prefixes has to be the best one
    const free = { small: 1, big: 0 };
    const { tries } = oddsOf([rows[0]], "Emerald", 0.04, free)!;
    expect(tries).toBeCloseTo(pool("p").length / 2, 1);
    // when the big orbs cost too much for that, only the small ones are used
    const small = oddsOf([rows[0]], "Emerald", 0.04, price)!;
    expect(small.tries).toBeCloseTo(pool("p").length, 1);
    expect(small.often).toBe(0);
  });
  it("stops early when the small orbs brought nothing, if that is cheaper", () => {
    const goal = 0.07 * MIDDLE;
    const cheap = oddsOf(rows, "Emerald", goal, price)!;
    expect(cheap.goOn).toBeGreaterThan(0);
    expect(cheap.often).toBeLessThan(0.5);
    // where the first two orbs are the dear ones, each jewel is played out
    const dear = oddsOf(rows, "Emerald", goal, { small: 9, big: 0 })!;
    expect(dear.tries).toBeLessThan(cheap.tries);
  });
  it("says so when it never gets there", () => {
    expect(oddsOf(rows, "Emerald", 1, price)).toBeNull();
  });
});

describe("one more orb on a jewel you have", () => {
  it("names the orb that adds the next mod", () => {
    const orb = (magic: boolean, prefixes: number, suffixes: number) =>
      nextOrb(magic, { prefixes, suffixes })?.orb;
    expect(orb(true, 0, 1)).toBe("Orb of Augmentation");
    expect(orb(true, 0, 0)).toBe("Regal Orb");
    expect(orb(false, 0, 1)).toBe("Exalted Orb");
    expect(orb(false, 0, 0)).toBeUndefined();
  });
  it("leaves out what the jewel has already", () => {
    const top = (at: number, damage: number) => ({
      ...row("s", at, damage),
      line: pool("s")[at][3].replace("#", String(pool("s")[at][4])),
    });
    const rows = [top(0, 0.05), top(1, 0.03)];
    const all = orbBrings(rows, "Emerald", ["s"], []);
    expect([all.of, all.good]).toEqual([pool("s").length, 2]);
    const less = orbBrings(rows, "Emerald", ["s"], [pool("s")[0][3]]);
    expect([less.of, less.good]).toEqual([pool("s").length - 1, 1]);
    expect(less.best!.line).toBe(rows[1].line);
  });
});
