import { describe, expect, it } from "vitest";
import { bundleFor, fewOf, fill } from "@/web/gloam/together";

const one = (
  id: string,
  key: string,
  ex: number,
  damage = 0,
  survival = 0,
) => ({
  id,
  key,
  ex,
  gain: { damage, survival },
});
type One = ReturnType<typeof one>;
/** nothing gets in the way of the others */
const plain = (picks: One[]) => ({
  damage: picks.reduce((a, p) => a * (1 + p.gain.damage), 1) - 1,
  survival: picks.reduce((a, p) => a * (1 + p.gain.survival), 1) - 1,
});
const ids = (list: Array<{ id: string }>) => list.map((c) => c.id).sort();

describe("what to buy together", () => {
  const list = [
    one("dagger", "hand", 10, 0.5),
    one("rune", "hand rune", 2, 0.2),
    one("cheap dagger", "hand", 4, 0.3),
    one("helmet", "helmet", 5, 0, 0.3),
  ];
  const worth = (c: One) => Math.log(1 + c.gain.damage + c.gain.survival);
  it("fits the money, one for each slot", () => {
    expect(ids(fill(list, 10, worth))).toEqual(["cheap dagger", "helmet"]);
    expect(ids(fill(list, 11, worth))).toEqual([
      "cheap dagger",
      "helmet",
      "rune",
    ]);
    expect(ids(fill(list, 17, worth))).toEqual(["dagger", "helmet", "rune"]);
    expect(fill(list, 1, worth)).toEqual([]);
  });
  it("waits until each was tried", () => {
    expect(bundleFor(list, 20, () => undefined)).toEqual({
      left: 4,
      bundle: null,
    });
  });
  it("says what each does among the others", () => {
    const { bundle } = bundleFor(list, 17, plain);
    expect(bundle!.ex).toBe(17);
    expect(bundle!.gain.damage).toBeCloseTo(0.8);
    const helmet = bundle!.picks.find((p) => p.pick.id === "helmet")!;
    expect(helmet.part.survival).toBeCloseTo(0.3);
    expect(helmet.part.damage).toBeCloseTo(0);
  });
  it("doesn't buy the same resistance twice", () => {
    const res = [
      one("boots", "boots", 5, 0, 0.3),
      one("gloves", "gloves", 5, 0, 0.3),
      one("ring", "ring", 5, 0.2),
    ];
    // either one reaches the cap
    const capped = (picks: One[]) => ({
      damage: picks.some((p) => p.id === "ring") ? 0.2 : 0,
      survival: picks.some((p) => p.gain.survival) ? 0.3 : 0,
    });
    const { bundle } = bundleFor(res, 10, capped);
    expect(bundle!.picks.map((p) => p.pick.id)).toContain("ring");
    expect(bundle!.gain).toEqual({ damage: 0.2, survival: 0.3 });
  });
  it("drops what does nothing beside the rest, and spends that money", () => {
    // three that reach the same cap, and a small one that always helps
    const res = ["boots", "gloves", "helmet"].map((s) => one(s, s, 4, 0, 0.3));
    const all = [...res, one("rune", "rune", 1, 0.02)];
    const capped = (picks: One[]) => ({
      damage: plain(picks).damage,
      survival: picks.some((p) => p.gain.survival) ? 0.3 : 0,
    });
    const { bundle } = bundleFor(all, 12, capped);
    expect(bundle!.picks).toHaveLength(2);
    expect(bundle!.ex).toBe(5);
  });
  it("doesn't spend most of the money on next to nothing", () => {
    const all = [one("rune", "rune", 1, 0.02), one("dear", "belt", 18, 0.02)];
    const { bundle } = bundleFor(all, 20, plain);
    expect(bundle!.picks.map((p) => p.pick.id)).toEqual(["rune"]);
  });
  it("wears one of a kind once, and leaves out what can't be put on", () => {
    const twice = [
      one("unique", "main hand", 2, 0.5),
      one("unique", "off hand", 2, 0.4),
      one("odd", "belt", 2, 0.9),
    ];
    const { bundle } = bundleFor(twice, 9, (p) =>
      p.some((x) => x.id === "odd") ? null : plain(p),
    );
    expect(bundle!.picks.map((p) => p.pick.key)).toEqual(["main hand"]);
  });
  it("keeps what is better or cheaper in each slot", () => {
    const some = [...list, one("bad dagger", "hand", 8, 0.1)];
    expect(ids(fewOf(some))).toEqual(ids(list));
  });
});
