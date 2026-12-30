import path from "node:path";
import { amend, put } from "@/web/gloam/ledger";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { openTess } from "../../../main/src/vision/tess";
import { readScreen, tooltipLines } from "../../../main/src/vision/read-screen";
import {
  costUnder,
  readHover,
  toLines,
} from "../../../main/src/vision/read-hover";
import { picture } from "./png";
import {
  count,
  emptySession,
  noteDay,
  perMap,
  rank,
  result,
  Row,
  sum,
  usualCost,
} from "@/web/gloam/ledger";
import { hovered, makeBook } from "@/web/gloam/rewards";
import { defaultGloam } from "@/web/gloam/config";
import { evaluateFit } from "@/web/gloam/build";
import { planFor } from "@/web/gloam/quick";
import { presetOf, requestFor, traitsOf } from "@/web/gloam/pricer";
import { mergeChanges } from "@/web/merge";

const row = (over: Partial<Row>): Row => ({
  key: "Chaos Orb",
  name: "Chaos Orb",
  count: 10,
  ex: 10,
  at: 1,
  live: true,
  spot: { x: 100, y: 100 },
  ...over,
});

describe("counting a stash tab", () => {
  it("updates a stack, and tells a second one by its place", () => {
    let rows = count([], row({}));
    rows = count(rows, row({ count: 14, spot: { x: 104, y: 98 } }));
    expect(rows).toHaveLength(1);
    rows = count(rows, row({ count: 5, spot: { x: 160, y: 100 } }));
    expect(rows).toHaveLength(2);
    const s = sum(rows, () => 12);
    expect(s.list).toMatchObject([{ count: 19, total: 228 }]);
    expect(s.ex).toBe(228);
  });
  it("keeps one of each rare item, wherever it lies, and its last price", () => {
    const ring = row({ key: "ring", name: "Ring", live: undefined, count: 1 });
    let rows = count([], { ...ring, ex: 8 });
    rows = count(rows, { ...ring, ex: null, spot: { x: 900, y: 9 } });
    expect(rows).toHaveLength(1);
    expect(sum(rows, () => 999).ex).toBe(8);
  });
  it("says what has no price", () => {
    const s = sum([row({ ex: null })], () => null);
    expect(s).toMatchObject({ ex: 0, unpriced: 1 });
  });
  it("keeps one number a day", () => {
    let d = noteDay([], "2026-12-29", 5);
    d = noteDay(d, "2026-12-30", 7);
    d = noteDay(d, "2026-12-30", 9);
    expect(d).toEqual([
      { day: "2026-12-29", ex: 5 },
      { day: "2026-12-30", ex: 9 },
    ]);
  });
});

describe("a session", () => {
  const s = {
    ...emptySession(),
    ran: 30 * 6e4,
    since: 0,
    maps: 6,
    way: 2,
    tablets: [
      { name: "a", ex: 10, uses: 10 },
      { name: "b", ex: 5, uses: 10 },
    ],
    other: 4,
  };
  it("takes waystones and the used share of tablets off", () => {
    expect(perMap(s)).toBe(3.5);
    const r = result({ ...s, since: 1000 }, 125, 1000 + 30 * 6e4);
    expect(r).toMatchObject({ ms: 36e5, cost: 25, net: 100, perHour: 100 });
  });
  it("can lose money, and says nothing about an hour too early", () => {
    expect(result({ ...s, ran: 6e4, since: null }, 0, 0)).toMatchObject({
      net: -25,
      perHour: null,
    });
  });
});

describe("the Ritual board", () => {
  const f = (name: string, ex: number | null, tribute: number | null) => ({
    key: name,
    name,
    count: 1,
    ex,
    tribute,
    at: 0,
  });
  it("spends the Tribute on what pays most for it, and defers the rest", () => {
    const got = rank(
      {
        have: 5000,
        rows: [
          f("Omen of Sinistral Erasure", 900, 14_000),
          f("Omen of Whittling", 600, 4000),
          f("Omen of Refreshment", 0.2, 90),
          f("Heavy Belt", null, 300),
          f("Omen of Dextral Annulment", 800, 15_000),
        ],
      },
      1,
    );
    expect(got.map((p) => [p.name, p.call])).toEqual([
      ["Omen of Whittling", "Take"],
      ["Omen of Sinistral Erasure", "Skip"],
      ["Omen of Dextral Annulment", "Skip"],
      ["Omen of Refreshment", "Skip"],
      ["Heavy Belt", "Check"],
    ]);
    const more = rank({ have: 6500, rows: got }, 1);
    expect(more[1]).toMatchObject({ call: "Defer" });
    expect(more[1].why).toContain("1400 to 2100");
  });
  it("goes by the guide's usual cost until you type one", () => {
    expect(usualCost("Omen of Greater Exaltation")).toEqual([90, 520]);
    expect(usualCost("Omen of Sinistral Exaltation")).toEqual([700, 1900]);
    expect(usualCost("Mageblood")).toBe(null);
    const [p] = rank(
      { have: null, rows: [f("Omen of Whittling", 500, null)] },
      1,
    );
    expect(p).toMatchObject({ guess: true, call: "Take", rate: 100 });
  });
});

describe("the item under the cursor", () => {
  let tess: Awaited<ReturnType<typeof openTess>>;
  beforeAll(async () => {
    tess = await openTess(path.join(__dirname, "../../../main/ocr"));
  }, 30_000);
  const book = makeBook(
    ["Heavy Belt"],
    [
      { name: "Omen of Whittling", ex: 600 },
      { name: "Chaos Orb", ex: 14 },
    ],
    [{ name: "Mageblood", base: "Heavy Belt", ex: 9000 }],
  );
  // drawn by hand in the game's font, not a real screenshot
  it.each([900, 1080, 1440])(
    "reads its name and Tribute at %i lines",
    (h) => {
      const at = { x: 416 / 1920, y: 266 / 1080 };
      const read = readScreen(picture(`favours-${h}.png`), tess.line, {
        page: tess.page,
        at,
      });
      expect(read.kind).toBe("hover");
      expect(hovered(read, book)).toMatchObject({
        name: "Omen of Whittling",
        ex: 600,
        cost: 3600,
      });
    },
    40_000,
  );
  it("stays quiet at the edge of the screen", () => {
    const img = { width: 100, height: 60, data: new Uint8Array(100 * 60 * 4) };
    expect(readHover(img, { x: 0.5, y: 0.5 }, () => [])).toEqual({
      labels: [],
      cost: null,
    });
  });
  it("joins words to lines and takes the number right below", () => {
    const w = (text: string, x0: number, y0: number, wide = 40) => ({
      text,
      x0,
      y0,
      x1: x0 + wide,
      y1: y0 + 20,
    });
    const words = [w("Whittling", 160, 2), w("Omen", 100, 0), w("far", 400, 0)];
    expect(toLines(words).map((l) => l.text)).toEqual([
      "Omen Whittling",
      "far",
    ]);
    const costs = [w("3,600", 80, 140), w("90", 190, 140), w("12", 80, 120)];
    expect(costUnder(costs, 100, 100, 1000)).toBe(3600);
    expect(costUnder(costs, 100, 300, 1000)).toBe(null);
  });
  it("finds a name between the words of a magic item", () => {
    const at = { x0: 0, x1: 1, y0: 0, y1: 1 };
    const way = makeBook(
      ["Heavy Belt"],
      [
        { name: "Waystone (Tier 9)", ex: 2 },
        { name: "Chaos Orb", ex: 20 },
      ],
      [],
    );
    const name = (...texts: string[]) =>
      hovered(
        { kind: "hover", labels: texts.map((text) => ({ text, ...at })) },
        way,
      )?.name;
    expect(name("Stash", "Profane Waystone (Tier 9) of Buffering")).toBe(
      "Waystone (Tier 9)",
    );
    expect(
      name("Use a Chaos Orb to take one mod away and add a new one"),
    ).toBeUndefined();
    expect(name("Storm Stride", "Bladed Shoes")).toBeUndefined();
  });
  it("puts only the tooltip's own lines in a report", () => {
    const l = (text: string, x0: number, y0: number) => ({
      text,
      x0,
      x1: x0 + 0.2,
      y0,
      y1: y0 + 0.02,
    });
    expect(
      tooltipLines([
        l("BuyerX: hello", 0, 0.42),
        l("Chaos Orb", 0.5, 0.4),
        l("Stack Size: 12/20", 0.5, 0.45),
        l("Removes a random modifier", 0.5, 0.5),
      ]),
    ).toEqual(["Chaos Orb", "Stack Size: 12/20"]);
  });
  it("knows uniques by name", () => {
    const labels = [{ text: "MAGEBLOOD", x0: 0, x1: 1, y0: 0, y1: 1 }];
    expect(hovered({ kind: "hover", labels }, book)).toMatchObject({
      name: "Mageblood",
      ex: 9000,
    });
  });
});

describe("waystones and tablets", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const WAY = `Item Class: Waystones
Rarity: Rare
Grim Path
Waystone (Tier 15)
--------
Monster Level: 79
Revives Available: 2 (augmented)
Item Rarity: +44% (augmented)
Waystone Drop Chance: +70% (augmented)
--------
Item Level: 80
--------
{ Prefix Modifier "Tough" (Tier: 1) }
20(20-25)% more Monster Life
--------
Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.`;
  it("looks up tier 15 by what it does for the loot, not lower ones", () => {
    const item = parseClipboard(WAY)._unsafeUnwrap();
    const plan = (text: string) => {
      const i = parseClipboard(text)._unsafeUnwrap();
      return planFor(i, evaluateFit(i, defaultGloam()), false);
    };
    expect(plan(WAY)).toBe("search");
    expect(plan(WAY.replace("Tier 15", "Tier 9"))).toBe("none");
    const preset = presetOf(item, "Standard");
    const traits = traitsOf(item, preset.stats);
    expect(traits.map((t) => t.label).sort()).toEqual([
      "Item rarity 44",
      "Waystone drop chance 70",
    ]);
    const body = JSON.stringify(requestFor(item, preset, traits, 0.85));
    expect(body).toContain('"map_tier":{"min":15');
    expect(body).toContain('"min":37');
    expect(body).toContain('"min":59');
  });
});

it("merges two windows' changes deep inside the ledger", () => {
  const base = { ledger: { session: { maps: 1, way: 2 }, board: { have: 1 } } };
  const here = { ledger: { session: { maps: 2, way: 2 }, board: { have: 1 } } };
  const there = {
    ledger: { session: { maps: 1, way: 5 }, board: { have: 9 } },
  };
  expect(
    mergeChanges(here, base, there, ["ledger", "session", "board"]),
  ).toEqual({ ledger: { session: { maps: 2, way: 5 }, board: { have: 9 } } });
});

describe("typed in by hand", () => {
  const live = (count: number, x = 0) => ({
    key: "Chaos Orb",
    name: "Chaos Orb",
    count,
    ex: 12,
    at: 1,
    live: true as const,
    spot: { x, y: 0 },
  });
  const boots = { key: "typed-1", name: "Boots", count: 1, ex: 5, at: 1 };
  it("joins what is there already", () => {
    const rows = put([live(10), live(5, 200), boots], live(3));
    expect(rows.filter((r) => r.live)).toHaveLength(1);
    expect(sum(rows, () => 12).ex).toBe(18 * 12 + 5);
    expect(put([boots], { ...boots, key: "typed-2" })).toHaveLength(2);
  });
  it("puts a number right over all its stacks", () => {
    const rows = amend([live(10), boots, live(5, 200)], live(15), { count: 7 });
    expect(rows).toHaveLength(2);
    expect(rows[0].count).toBe(7);
    expect(amend([boots], live(1), { count: 7 })).toEqual([boots]);
  });
});
