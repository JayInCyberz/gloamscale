import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam } from "@/web/gloam/config";
import {
  byLuck,
  placesIn,
  ranWith,
  sayToll,
  seenOf,
  tollsOf,
} from "@/web/gloam/mod-tolls";
import { waystoneFor } from "@/web/gloam/my-waystone";
import type { MapRun } from "@/web/gloam/where";

const CRIT = "Monsters have #% increased Critical Hit Chance";
const way = (...mods: string[]) =>
  parseClipboard(
    `Item Class: Waystones\nRarity: Rare\nDire Trail\nWaystone (Tier 15)\n--------\nMonster Level: 79\nRevives Available: 1\n--------\nItem Level: 79\n--------\n${mods
      .map((m) => `{ Suffix Modifier "X" (Tier: 1) }\n${m}`)
      .join("\n")}`,
  )._unsafeUnwrap();
const run = (i: number, mods?: number[], deaths = 0): MapRun => ({
  id: "mapx",
  seed: i,
  at: i,
  ms: 3e5,
  area: 79,
  deaths,
  ...(mods && { mods }),
});

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("what waystone mods cost you", () => {
  it("keeps the mods of the one you checked right before the map", () => {
    const seen = seenOf(
      way("Monsters have 300% increased Critical Hit Chance"),
      1000,
    );
    expect(seen).toEqual({ at: 1000, tier: 15, mods: [CRIT] });
    expect(ranWith(seen, { ...run(2000), area: 79 })).toEqual([CRIT]);
    // a corrupted one is a level higher
    expect(ranWith(seen, { ...run(2000), area: 80 })).toEqual([CRIT]);
    // of another tier, or too long ago
    expect(ranWith(seen, { ...run(2000), area: 75 })).toBeNull();
    expect(ranWith(seen, run(36e5))).toBeNull();
    expect(ranWith(null, run(2000))).toBeNull();
  });
  it("writes each mod down once", () => {
    const list = ["a"];
    expect(placesIn(list, ["b", "a"])).toEqual([1, 0]);
    expect(placesIn(list, ["b"])).toEqual([1]);
    expect(list).toEqual(["a", "b"]);
  });
  it("knows chance from a pattern", () => {
    // both deadly maps of four are the two with it: 1 of 6 ways to draw them
    expect(byLuck(2, 2, 2, 4)).toBeCloseTo(1 / 6);
    expect(byLuck(0, 3, 2, 10)).toBeCloseTo(1);
    const runs = [
      ...[1, 2, 3, 4, 5].map((i) => run(i, [0, 1], 1)),
      run(6, [0]),
      ...Array.from({ length: 20 }, (_, i) => run(10 + i, [1], i < 3 ? 2 : 0)),
      // nothing known of its waystone
      run(50, undefined, 1),
    ];
    const [first, second] = tollsOf(runs, [CRIT, "b"]);
    expect(first).toMatchObject({ ref: CRIT, runs: 6, died: 5, sure: true });
    expect(sayToll(first)).toBe(
      "You died in 5 of 6 maps with it, and in 3 of 20 without.",
    );
    expect(second.sure).toBe(false);
  });
  it("warns you of it on the next waystone", () => {
    const cfg = defaultGloam();
    Object.assign(cfg.res, { fire: 75, cold: 75, lightning: 75, chaos: 75 });
    const item = way("Monsters have 300% increased Critical Hit Chance");
    const before = waystoneFor(cfg, item);
    cfg.mapMods = [CRIT, "b"];
    cfg.mapRuns = Array.from({ length: 26 }, (_, i) =>
      run(i, [i < 6 ? 0 : 1], i < 5 || i > 23 ? 1 : 0),
    );
    const after = waystoneFor(cfg, item);
    expect(after.dangers[0].why).toBe(
      "You died in 5 of 6 maps with it, and in 2 of 20 without.",
    );
    expect(after.dangers[0].weight).toBe(before.dangers[0].weight + 1.5);
    // your own word goes first
    cfg.mapRules = { [CRIT]: "fine" };
    expect(waystoneFor(cfg, item).dangers[0].weight).toBe(0);
  });
});
