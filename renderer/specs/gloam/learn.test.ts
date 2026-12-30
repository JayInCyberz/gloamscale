import { describe, expect, it } from "vitest";
import { ItemCategory } from "@/parser";
import type { PriceInfo } from "@/web/gloam/build";
import {
  kindOf,
  learn,
  Lesson,
  lessonFor,
  lessonsOf,
  sayLesson,
  withLesson,
} from "@/web/gloam/learn";
import { mend, Sale, see, Seen, sell, unsell } from "@/web/gloam/sales";
import { random } from "@/web/gloam/bench";

const H = 36e5;
const ring = (more: Partial<Seen> = {}): Seen => ({
  key: "ring",
  name: "Gloom Loop",
  amount: 20,
  currency: "exalted",
  ex: 20,
  est: 20,
  kind: "jewellery",
  league: "L",
  ...more,
});

describe("what a listing teaches", () => {
  it("knows how long it was on sale, and between which looks it went", () => {
    let l = see([], ring(), 0);
    l = see(l, ring(), 5 * H);
    l = sell(l, "ring", 9 * H);
    expect(lessonsOf(l)).toEqual([
      expect.objectContaining({ over: 0, from: 5, to: 9, kind: "jewellery" }),
    ]);
    // the trade just happened, so the moment is known
    const now = sell(see([], ring(), 0), "ring", 9 * H, true);
    expect(lessonsOf(now)[0]).toMatchObject({ from: 9, to: 9 });
    expect(unsell(now, "ring", 9 * H)[0].exact).toBeUndefined();
  });
  it("counts a price that didn't sell, up to the last look", () => {
    let l = see([], ring({ amount: 40, ex: 40 }), 0);
    expect(lessonsOf(l)).toEqual([]);
    l = see(l, ring({ amount: 40, ex: 40 }), 30 * H);
    expect(lessonsOf(l)[0]).toMatchObject({ from: 30, to: null });
    // marked down: the old price stays a lesson, the new one starts over
    l = sell(see(l, ring(), 48 * H), "ring", 50 * H, true);
    const [tried, sold] = lessonsOf(l);
    expect(tried.over).toBeCloseTo(Math.log(2));
    expect(tried).toMatchObject({ from: 48, to: null });
    expect(sold).toMatchObject({ over: 0, to: 2 });
  });
  it("leaves out gifts, other leagues and what has no price to compare", () => {
    const l = sell(see([], ring(), 0), "ring", H);
    expect(lessonsOf(l, "L")).toHaveLength(1);
    expect(lessonsOf(l, "other")).toHaveLength(0);
    expect(lessonsOf(mend(l, "ring", H, { skip: true }))).toHaveLength(0);
    const less = mend(l, "ring", H, { amount: 10 });
    expect(less[0]).toMatchObject({ amount: 10, ex: 10 });
    expect(lessonsOf(less)[0].over).toBeCloseTo(Math.log(0.5));
    const old = { ...l[0], est: undefined, kind: undefined } as Sale;
    expect(lessonsOf([old])).toHaveLength(0);
  });
  it("sorts items into kinds", () => {
    expect(kindOf({ category: ItemCategory.Dagger })).toBe("weapon");
    expect(kindOf({ category: ItemCategory.Boots })).toBe("armour");
    expect(kindOf({ category: ItemCategory.Tablet })).toBe("map");
    expect(kindOf({ category: undefined })).toBe("other");
  });
});

/** Lists `n` things at the app's corrected price in a market that is off by `real` */
function market(real: number, n: number, seed: number, ask = 1) {
  const dice = random(seed);
  const bell = () =>
    Math.sqrt(-2 * Math.log(1 - dice())) * Math.cos(2 * Math.PI * dice());
  const lessons: Lesson[] = [];
  let factor = 1;
  for (let i = 0; i < n; i += 1) {
    const over = Math.log(factor * ask);
    // no two items are off by the same
    const truth = Math.log(real) + 0.3 * bell();
    const speed = (Math.LN2 / 24) * Math.exp((truth - over) / 0.3);
    const gone = -Math.log(1 - dice()) / speed;
    // looked at once a day, and marked down after three days
    const seen = Math.min(72, 24 * Math.floor(gone / 24));
    lessons.push({
      kind: "armour",
      over,
      from: seen,
      to: gone > 72 ? null : seen + 24,
      at: 0,
      thin: false,
    });
    factor = lessonFor(learn(lessons, 0), "armour")?.factor ?? 1;
  }
  return factor;
}
const mean = (f: (seed: number) => number) =>
  Array.from({ length: 60 }, (_, i) => f(i + 1)).reduce((a, b) => a + b) / 60;

describe("correcting the price", () => {
  it("finds the way back when the app is off", () => {
    expect(mean((s) => market(1.35, 25, s))).toBeGreaterThan(1.2);
    expect(mean((s) => market(1.35, 25, s))).toBeLessThan(1.45);
    expect(mean((s) => market(0.7, 25, s))).toBeLessThan(0.82);
    expect(mean((s) => market(0.7, 25, s))).toBeGreaterThan(0.62);
  });
  it("leaves good prices alone", () => {
    const f = mean((s) => market(1, 25, s));
    expect(f).toBeGreaterThan(0.93);
    expect(f).toBeLessThan(1.07);
    // selling cheap on purpose doesn't make things worth less
    expect(mean((s) => market(1, 25, s, 0.6))).toBeGreaterThan(0.85);
  });
  it("says nothing on two sales, and little on three", () => {
    const fast: Lesson = {
      kind: "armour",
      over: 0,
      from: 0,
      to: 1,
      at: 0,
      thin: false,
    };
    expect(lessonFor(learn([fast, fast], 0), "armour")).toBeNull();
    const three = lessonFor(learn([fast, fast, fast], 0), "armour")!;
    expect(three.factor).toBeGreaterThan(1.03);
    expect(three.factor).toBeLessThan(1.35);
    // another kind gets half of it
    const other = lessonFor(learn([fast, fast, fast], 0), "weapon")!;
    expect(other.factor).toBeLessThan(three.factor);
    expect(sayLesson(three)).toMatch(/^Raised \d+%, because your own armour/);
  });
  it("never asks more than a better one costs", () => {
    const price = {
      list: 10,
      quick: 8,
      mid: 11,
      cap: 11,
      source: "listings",
    } as PriceInfo;
    const up = { factor: 1.4, sold: 5, sat: 0, of: "armour" };
    expect(withLesson(price, up)).toMatchObject({ list: 11, raw: 10 });
    expect(withLesson({ ...price, cap: 10 }, up).lesson).toBeUndefined();
    expect(withLesson(price, { ...up, factor: 0.8 }).list).toBe(8);
    expect(withLesson(price, null)).toBe(price);
  });
});
