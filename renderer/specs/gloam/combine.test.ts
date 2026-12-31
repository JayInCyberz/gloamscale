import { describe, expect, it } from "vitest";
import { combos, recipes } from "@/web/gloam/combine";

const flat = [0, 0, 0, 0, 0, 0, 0];
const row = (
  name: string,
  value: number,
  points: Array<number | null> = flat,
  volume = 1e4,
) => ({ name, value, points, volume });
const rich = { free: 1e5, tied: 0 };
const at = (
  envy: number,
  disgust: number,
  points?: Array<number | null>,
  volume?: number,
) =>
  combos(
    [row("Liquid Envy", envy), row("Liquid Disgust", disgust, points, volume)],
    rich,
    300,
  );

describe("put together and sell", () => {
  it("knows which three make what", () => {
    const made = (names: string[]) => recipes(names).map((r) => r.to);
    expect(
      made([
        "Lesser Iron Rune",
        "Iron Rune",
        "Greater Iron Rune",
        "Perfect Iron Rune",
      ]).sort(),
    ).toEqual(["Greater Iron Rune", "Iron Rune"]);
    expect(made(["Lesser Essence of Ice", "Essence of Ice"])).toEqual([
      "Essence of Ice",
    ]);
    // a part the exchange doesn't trade: nothing to say
    expect(made(["Origin Core", "Origin Cradle"])).toEqual([]);
  });
  it("counts what the parts cost", () => {
    const [c] = at(0.1, 0.36);
    expect(c.cost).toBeCloseTo(0.3);
    expect(c.gain).toBeCloseTo(0.2);
    expect(c).toMatchObject({ held: 7, of: 7 });
    expect(at(0.1, 0.31)).toEqual([]);
  });
  it("wants a gap that lasted, not one of today", () => {
    // it was worth half until yesterday
    expect(at(0.1, 0.36, [-50, -50, -50, -50, -50, -50, 0])).toEqual([]);
    // one bad day is named
    expect(at(0.1, 0.36, [0, 0, -50, 0, 0, 0, 0])[0]).toMatchObject({
      held: 6,
      of: 7,
    });
    expect(at(0.1, 0.36, [null, null, null, null, null, 0, 0])).toEqual([]);
    expect(at(0.1, 0.36, flat, 2)).toEqual([]);
  });
  it("fits your money", () => {
    const rows = [row("Liquid Envy", 0.1), row("Liquid Disgust", 0.36)];
    expect(combos(rows, { free: 0, tied: 0 }, 300)[0].times).toBe(0);
    const some = combos(rows, { free: 2000, tied: 0 }, 300)[0].times;
    expect(some).toBeGreaterThan(0);
    expect(some * 90).toBeLessThan(1000);
  });
});
