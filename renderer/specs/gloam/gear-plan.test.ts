import { readFileSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, ITEM_BY_REF } from "@/assets/data";
import { setTiers } from "@/web/gloam/tiers";
import {
  defaultGloam,
  DEFAULT_WEIGHTS,
  Element,
  ELEMENTS,
  ScoredMod,
  WornItem,
} from "@/web/gloam/config";
import {
  Piece,
  planGear,
  PlanInput,
  Res,
  SomeRes,
} from "@/web/gloam/gear-plan";
import { RES_RUNES } from "@/web/gloam/runes";
import { readCharacter } from "@/web/gloam/pob";
import { RES_KEY, wornFrom } from "@/web/gloam/build";
import { wantsFor } from "@/web/gloam/use-gear-plan";
import { buildRequest } from "@/web/gloam/shop";

const res = (cold: number, chaos: number, lightning = 75, fire = 75): Res => ({
  cold,
  chaos,
  lightning,
  fire,
});
const mod = (el: Element, value: number): ScoredMod => ({
  text: "",
  key: RES_KEY[el],
  els: [el],
  value,
  quality: 0.5,
  demand: 1,
});
const life = (value: number): ScoredMod => ({
  text: "",
  key: "life",
  els: [],
  value,
  quality: value / 150,
  demand: 1,
});
const mods = (r: SomeRes) =>
  ELEMENTS.flatMap((e) => (r[e] ? [mod(e, r[e])] : []));
const worn = (
  slot: string,
  r: SomeRes,
  more: Partial<WornItem> = {},
): WornItem => ({
  slot,
  name: slot,
  rarity: "Rare",
  ...more,
  mods: [...mods(r), ...(more.mods ?? [])],
});
let id = 0;
const piece = (ex: number, r: SomeRes, more: Partial<Piece> = {}): Piece => ({
  id: `p${id++}`,
  name: "x",
  base: "",
  price: "",
  ex,
  seller: "",
  listed: "",
  link: "",
  lines: [],
  res: r,
  mods: mods(r),
  emptySockets: 0,
  ...more,
});
const PRICES: Record<string, number> = {
  "Glacial Rune": 1,
  "Greater Glacial Rune": 4,
  "Storm Rune": 1,
  "Desert Rune": 1,
  "Soul Core of Tacati": 3,
  "Artificer's Orb": 2,
};
const plan = (more: Partial<PlanInput>) =>
  planGear({
    res: res(2, -15),
    worn: [],
    wholeCharacter: true,
    level: 70,
    weights: DEFAULT_WEIGHTS,
    budgetEx: 50,
    pieces: {},
    priceOf: (n) => PRICES[n] ?? null,
    ...more,
  });

describe("gear plan", () => {
  it("does nothing when nothing helps", () => {
    const { best, cheaper } = plan({});
    expect(best).toMatchObject({ steps: [], ex: 0, after: res(2, -15) });
    expect(cheaper).toBeNull();
    expect(best.short).toEqual([
      { el: "cold", by: 73 },
      { el: "chaos", by: 45 },
    ]);
  });
  it("fills empty sockets, and counts the orb for a new one", () => {
    const helmet = worn(
      "Helmet",
      {},
      { sockets: { empty: 1, current: 1, max: 2 } },
    );
    const { best } = plan({ worn: [helmet], res: res(47, 30) });
    expect(best.after).toEqual(res(75, 30));
    expect(best.steps[0].runes.map((r) => r.name)).toEqual([
      "Glacial Rune",
      "Glacial Rune",
    ]);
    expect(best.steps[0].addSockets).toBe(1);
    expect(best.ex).toBe(4);
  });
  it("adds no socket to a corrupted piece", () => {
    const helmet = worn(
      "Helmet",
      {},
      { corrupted: true, sockets: { empty: 0, current: 0, max: 1 } },
    );
    expect(plan({ worn: [helmet] }).best.steps).toEqual([]);
  });
  it("counts what the old piece and its runes gave", () => {
    const belt = worn("Belt", { fire: 20 }, { runes: { fire: 14 } });
    const { best } = plan({
      worn: [belt],
      res: res(40, 30, 75, 80),
      pieces: {
        Belt: [piece(1, { cold: 35 }), piece(9, { cold: 35, fire: 29 })],
      },
    });
    // the cheap one would drop fire to 46
    expect(best.ex).toBe(9);
    expect(best.after).toEqual(res(75, 30, 75, 75));
  });
  it("never puts one ring on both hands", () => {
    const one = piece(2, { cold: 36 });
    const { best } = plan({
      res: res(3, 30),
      pieces: { "Left ring": [one], "Right ring": [one] },
    });
    expect(best.steps).toHaveLength(1);
    expect(best.after.cold).toBe(39);
  });
  it("leaves uniques on, and unknown slots alone", () => {
    const pieces = {
      Belt: [piece(1, { cold: 40 })],
      Amulet: [piece(1, { cold: 40 })],
    };
    const belt = worn("Belt", {}, { rarity: "Unique" });
    expect(
      plan({ worn: [belt], pieces, wholeCharacter: false }).best.steps,
    ).toEqual([]);
    expect(
      plan({ worn: [belt], pieces }).best.steps.map((s) => s.slot),
    ).toEqual(["Amulet"]);
  });
  it("prefers the piece that keeps your life", () => {
    const belt = worn("Belt", {}, { mods: [life(120)] });
    const keeps = piece(
      6,
      { cold: 40 },
      { mods: [...mods({ cold: 40 }), life(120)] },
    );
    const { best } = plan({
      worn: [belt],
      res: res(35, 30),
      pieces: { Belt: [piece(5, { cold: 40 }), keeps] },
    });
    expect(best.steps[0].buy!.id).toBe(keeps.id);
    expect(best.steps[0].lose).toEqual([]);
  });
  it("says what you give up", () => {
    const belt = worn("Belt", {}, { mods: [life(120)] });
    const { best } = plan({
      worn: [belt],
      res: res(35, 30),
      pieces: { Belt: [piece(5, { cold: 40 })] },
    });
    expect(best.steps[0].lose).toEqual([{ label: "life", needed: false }]);
  });
  it("warns about an attribute you need, and avoids it when it can", () => {
    const dex = { ...life(20), key: "dex", quality: 0.6 };
    const belt = worn("Belt", {}, { mods: [dex] });
    const cheapOne = piece(5, { cold: 40 });
    const keeps = piece(
      12,
      { cold: 40 },
      { mods: [...mods({ cold: 40 }), dex] },
    );
    const base = { worn: [belt], res: res(35, 30), spare: { dex: 5 } };
    const one = plan({ ...base, pieces: { Belt: [cheapOne] } }).best.steps[0];
    expect(one.lose).toEqual([{ label: "dexterity", needed: true }]);
    const two = plan({ ...base, pieces: { Belt: [cheapOne, keeps] } });
    expect(two.best.steps[0].buy!.id).toBe(keeps.id);
  });
  it("offers most of the way for less", () => {
    const { best, cheaper } = plan({
      res: res(15, 30),
      pieces: {
        Belt: [piece(3, { cold: 40 })],
        Amulet: [piece(30, { cold: 20 })],
      },
    });
    expect(best.ex).toBe(33);
    expect(cheaper!.ex).toBe(3);
  });
  it("fills the deepest hole first when it can't fill them all", () => {
    const priceOf = (name: string) => (/^Greater/.test(name) ? 1 : null);
    const { best } = plan({
      res: res(-26, 30, 13, 22),
      worn: [
        { ...worn("Helmet", {}), sockets: { empty: 2, current: 2, max: 2 } },
        { ...worn("Boots", {}), sockets: { empty: 2, current: 2, max: 2 } },
      ],
      pieces: {},
      priceOf,
    });
    const { cold, lightning, fire } = best.after;
    expect(Math.min(cold, lightning, fire)).toBeGreaterThanOrEqual(22);
  });
  it("finds what trying every mix finds", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const some = () => ({
      cold: rnd(3) ? rnd(40) : 0,
      chaos: rnd(2) ? rnd(25) : 0,
      lightning: rnd(2) ? rnd(40) : 0,
      fire: rnd(2) ? rnd(40) : 0,
    });
    const slots = [
      "Helmet",
      "Boots",
      "Amulet",
      "Belt",
      "Left ring",
      "Right ring",
    ];
    for (let round = 0; round < 25; round++) {
      const start = res(rnd(60), rnd(40) - 20, 60 + rnd(30), 60 + rnd(30));
      const gear = slots.map((s) => worn(s, some()));
      const rings = [0, 1, 2].map(() => piece(1 + rnd(20), some()));
      const pieces = Object.fromEntries(
        slots.map((s) => [
          s,
          s.endsWith("ring")
            ? rings
            : [0, 1, 2].map(() => piece(1 + rnd(20), some())),
        ]),
      );
      const input = { res: start, worn: gear, pieces, priceOf: () => null };
      const { best } = plan(input);
      const score = (after: Res, ex: number) => {
        const hole = (goal: number, now: number) => {
          const gap = Math.max(0, goal - now);
          return gap + (gap * gap) / goal;
        };
        const gap = (r: Res) =>
          (hole(75, r.cold) + hole(75, r.lightning) + hole(75, r.fire)) * 4.5 +
          hole(30, r.chaos) * 2.5 * 3.5;
        return gap(after) + (0.1 * gap(start) * ex) / 50;
      };
      let top = Infinity;
      const walk = (i: number, r: Res, ex: number, used: string[]) => {
        if (ex > 50) return;
        if (i === slots.length) {
          const ok = ELEMENTS.every(
            (el) => r[el] >= Math.min(start[el], el === "chaos" ? 30 : 75),
          );
          if (ok) top = Math.min(top, score(r, ex));
          return;
        }
        walk(i + 1, r, ex, used);
        for (const p of pieces[slots[i]]) {
          if (used.includes(p.id)) continue;
          const next = { ...r };
          for (const el of ELEMENTS)
            next[el] += (p.res[el] ?? 0) - fromWorn(gear[i], el);
          walk(i + 1, next, ex + p.ex, [...used, p.id]);
        }
      };
      walk(0, start, 0, []);
      expect(score(best.after, best.ex)).toBeCloseTo(top, 5);
      expect(best.ex).toBeLessThanOrEqual(50);
    }
  });
  it("stays quick with full lists", () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const list = () =>
      Array.from({ length: 10 }, () =>
        piece(
          1 + rnd(25),
          { cold: rnd(45), chaos: rnd(20), lightning: rnd(30), fire: rnd(30) },
          { emptySockets: rnd(3) },
        ),
      );
    const slots = [
      "Helmet",
      "Body armour",
      "Gloves",
      "Boots",
      "Amulet",
      "Belt",
      "Left ring",
      "Right ring",
    ];
    const rings = list();
    const from = performance.now();
    const { best } = plan({
      worn: slots.map((s) =>
        worn(
          s,
          { cold: rnd(10), lightning: rnd(30), fire: rnd(30) },
          { sockets: { empty: 1, current: 1, max: 2 } },
        ),
      ),
      pieces: Object.fromEntries(
        slots.map((s) => [s, s.endsWith("ring") ? rings : list()]),
      ),
    });
    const ms = performance.now() - from;
    if (process.env.SHOW)
      writeFileSync(
        process.env.SHOW,
        JSON.stringify([ms, best.ex, best.after]),
      );
    expect(ms).toBeLessThan(3000);
    expect(best.after.lightning).toBeGreaterThanOrEqual(75);
    expect(best.after.fire).toBeGreaterThanOrEqual(75);
  });
});
const fromWorn = (w: WornItem, el: Element) =>
  w.mods.reduce((n, m) => (m.els.includes(el) ? n + m.value : n), 0);

describe("with the game's data", () => {
  setupTests();
  beforeAll(async () => {
    await init("en");
    setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
  });
  it("knows each rune by its real name and value", () => {
    for (const rune of RES_RUNES) {
      const info = ITEM_BY_REF("ITEM", rune.name)?.[0] as unknown as {
        augment: Array<{
          categories: string[];
          string: string;
          values: number[];
        }>;
      };
      const armour = info.augment.find((a) => a.categories.includes("Helmet"))!;
      expect([rune.name, armour.values[0]]).toEqual([
        rune.name,
        Object.values(rune.gives)[0],
      ]);
      expect(armour.string).toMatch(/Resistances?$/);
    }
  });
  it("searches for the resistances you lack most", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    cfg.character = { level: 74, skills: [], stats: {} } as never;
    const keys = wantsFor(cfg)[0].any.map((s) => s.key);
    expect(keys).toEqual(["lightRes", "fireRes"]);
    cfg.res = { fire: 75, cold: 75, lightning: 75, chaos: 16 };
    expect(wantsFor(cfg)[0].any.map((s) => s.key)).toEqual(["chaosRes"]);
  });
  it("searches each open slot once for two useful resistances", async () => {
    const c = await readCharacter(
      readFileSync("specs/gloam/pob-import.txt", "utf8"),
    );
    const cfg = defaultGloam();
    cfg.character = c.info;
    cfg.worn = c.gear.map((g) => wornFrom(g.item, g.slot, g));
    const wants = wantsFor(cfg);
    expect(wants.map((w) => w.slot)).not.toContain("Belt"); // a unique
    expect(wants.filter((w) => w.category === "Ring")).toHaveLength(1);
    for (const want of wants) {
      const { query } = buildRequest(want, 60, cfg.character, "securable");
      const groups = query.stats.filter((s) => s.type === "count");
      expect(groups.map((g) => [g.value!.min, g.filters.length])).toEqual([
        [1, 2],
        [2, 4],
      ]);
      expect(query.stats.every((g) => g.filters.length)).toBe(true);
    }
  });
});
