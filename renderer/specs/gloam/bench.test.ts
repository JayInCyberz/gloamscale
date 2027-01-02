import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { Piece, play, Start, Tools, Way, waysFrom } from "@/web/gloam/bench";
import {
  basesOf,
  boneMods,
  fitWorth,
  fromScratch,
  landing,
  NOT_WEAPON,
  setAtOf,
  setCraftData,
  stepDoes,
} from "@/web/gloam/craft";
import { defaultGloam, ELEMENTS, fitOf, ScoredMod } from "@/web/gloam/build";
import { byBuiltIn, ITEM_CLASSES, plainLines } from "@/web/gloam/pieces";
import { setTiers } from "@/web/gloam/tiers";

const data = (name: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
beforeAll(() => {
  setTiers(data("tiers"));
  setCraftData(data("craft"));
});

const piece = (
  side: "p" | "s",
  group: string,
  worth: number,
  more: Partial<Piece> = {},
): Piece => ({ side, group, level: 50, v: [worth, 0, 0, 0, 0], ...more });
const worth = (mods: Piece[]) => mods.reduce((a, m) => a + m.v[0], 0);
const POOL = [
  ...[1, 2, 3, 4].map((n) => piece("p", `p${n}`, n)),
  ...[1, 2, 3, 4].map((n) => piece("s", `s${n}`, n)),
];
const tools = (priceOf: (n: string) => number | null = () => 1): Tools => ({
  pool: () => POOL,
  essences: [],
  swaps: [],
  bone: "Collarbone",
  marks: ["Vermilion Gold", "Auric Gold", "Eternal Gold"],
  priceOf,
});
const rare = (mods: Piece[]): Start => ({
  rarity: "rare",
  itemLevel: 80,
  mods,
  unsure: false,
});
/** what the item ends up as, many times over */
function ends(way: Way, start: Start) {
  const seen: Piece[][] = [];
  play(
    way,
    start,
    (mods) => {
      seen.push([...mods]);
      return -1;
    },
    0,
    200,
  );
  return seen.filter((m) => m.length);
}

describe("how often each mod comes up", () => {
  it("draws a low roll far more often than the top one", () => {
    const mods = landing(setAtOf("Glass Shank")!, "Daggers", true);
    const phys = mods
      .filter((m) => m.group === "LocalPhysicalDamagePercent")
      .sort((a, b) => a.level - b.level);
    expect(phys.length).toBeGreaterThan(5);
    expect(phys[0].often!).toBeGreaterThan(phys[phys.length - 1].often! * 10);
    expect(mods.every((m) => m.often! > 0)).toBe(true);
  });
});

describe("what only a bone brings", () => {
  it("knows the lords' mods of a base, and the omen for rings and weapons", () => {
    const ring = boneMods("Ruby Ring", 75);
    expect(
      ring.find((m) => /Lightning and Chaos/.test(m.lines[0])),
    ).toMatchObject({ lord: "Ulaman", omen: "Omen of the Sovereign" });
    const cap = boneMods("Corsair Cap", 75);
    expect(cap.length).toBeGreaterThan(5);
    expect(cap.every((m) => m.omen === null)).toBe(true);
    expect(boneMods("Ruby Ring", 60)).toEqual([]);
  });
});

describe("the crafting bench", () => {
  const six = [
    piece("p", "a", 5, { locked: true }),
    piece("p", "b", 0.1, { level: 1 }),
    piece("p", "c", 5),
    piece("s", "d", 5),
    piece("s", "e", 0.1, { level: 2 }),
    piece("s", "f", 5),
  ];
  it("never touches a locked mod, and never has two of a kind", () => {
    const start = rare(six);
    const ways = waysFrom(start, tools(), worth);
    expect(ways.length).toBeGreaterThan(3);
    for (const way of ways)
      for (const mods of ends(way, start)) {
        expect(mods.some((m) => m.group === "a")).toBe(true);
        expect(mods.length).toBeLessThanOrEqual(6);
        expect(new Set(mods.map((m) => m.side + m.group)).size).toBe(
          mods.length,
        );
        for (const side of ["p", "s"])
          expect(mods.filter((m) => m.side === side).length).toBeLessThan(4);
      }
  });
  it("adds only on the side an omen names", () => {
    const start = rare([piece("p", "a", 5), piece("s", "d", 5)]);
    const ways = waysFrom(start, tools(), worth).filter(
      (w) =>
        w.steps.length === 1 &&
        /Exalted/.test(w.steps[0].use) &&
        /Sinistral/.test(w.steps[0].omen ?? ""),
    );
    expect(ways.length).toBeGreaterThan(0);
    for (const way of ways)
      for (const mods of ends(way, start))
        expect(mods.filter((m) => m.side === "s")).toHaveLength(1);
  });
  it("gets a lord's mod to pick with the omen that asks for it", () => {
    const start = rare([piece("p", "a", 5), piece("s", "d", 5)]);
    const lord = piece("s", "FireAndChaos", 9, { lord: "Amanamu" });
    const ways = waysFrom(
      start,
      {
        ...tools(),
        lords: [
          { omen: "Omen of the Liege", pool: [lord] },
          // nothing of this one helps
          { omen: "Omen of the Sovereign", pool: [piece("s", "x", 0)] },
        ],
      },
      worth,
    ).filter((w) => w.steps.some((x) => /of the/.test(x.omen ?? "")));
    expect(ways.length).toBeGreaterThan(0);
    for (const way of ways) {
      expect(way.steps.map((x) => x.omen)).not.toContain(
        "Omen of the Sovereign",
      );
      expect(way.steps[0].use).toBe("Preserved Collarbone");
    }
    const alone = ways.find((w) => w.steps.length === 1)!;
    // it is the best there is, so it is picked every time
    expect(play(alone, start, worth, 19, 200).chance).toBe(1);
  });
  it("leaves out what has no price", () => {
    const some = tools((n) => (/Omen|bone|Gold/.test(n) ? null : 1));
    for (const w of waysFrom(rare(six), some, worth))
      for (const s of w.steps) {
        expect(s.omen).toBeUndefined();
        expect(s.use).not.toMatch(/bone|Gold/);
      }
  });
  it("uses plain Forgemarks and Gnawed bones up to item level 64 only", () => {
    const used = (itemLevel: number, mods: Piece[]) =>
      new Set(
        waysFrom({ ...rare(mods), itemLevel }, tools(), worth).flatMap((w) =>
          w.steps.map((s) => s.use),
        ),
      );
    const full = six.slice(1);
    expect(used(64, full)).toContain("Vermilion Gold");
    expect(used(64, full)).toContain("Gnawed Collarbone");
    for (const level of [65, 76]) {
      expect(used(level, full)).toContain("Auric Gold");
      expect(used(level, full)).not.toContain("Vermilion Gold");
      expect(used(level, full)).not.toContain("Gnawed Collarbone");
    }
  });
  it("says what every step does", () => {
    for (const w of waysFrom(rare(six.slice(0, 4)), tools(), worth))
      for (const s of w.steps) expect(stepDoes(s)).not.toBe("");
  });
});

describe("the quick fit score", () => {
  it("is the same as the slow one", () => {
    const cfg = defaultGloam();
    const base = { cold: 40, chaos: -15, lightning: 70, fire: 75 };
    const mod = (els: ScoredMod["els"], key: string | null, value: number) =>
      ({ text: "", key, els, value, quality: 0.6, demand: 0 }) as ScoredMod;
    const mods = [
      mod(["cold"], "coldRes", 44),
      mod(["lightning"], "lightRes", 30),
      mod([], "life", 90),
      mod(["chaos"], "chaosRes", 22),
    ];
    const { vec, worth: score } = fitWorth(cfg, base, []);
    const quick = score(mods.map((m) => ({ v: vec([m]) }) as Piece));
    expect(ELEMENTS).toHaveLength(4);
    expect(quick).toBeCloseTo(fitOf(mods, cfg.weights, base, true), 0);
  });
});

describe("from a bare base", () => {
  const PRICES: Record<string, number> = {
    "Orb of Transmutation": 0.05,
    "Orb of Augmentation": 0.05,
    "Regal Orb": 0.3,
    "Chaos Orb": 15,
    "Orb of Alchemy": 0.3,
  };
  it("counts the failed tries and their bases", () => {
    const go = (price: number) =>
      fromScratch(
        "Sapphire Ring",
        "Rings",
        80,
        "Left ring",
        defaultGloam(),
        (n) => PRICES[n] ?? null,
        price,
      )!;
    const cheap = go(1).ways[0];
    expect(cheap.total).toBeCloseTo((cheap.cost + 1) / cheap.chance);
    expect(cheap.total).toBeGreaterThan(cheap.cost + 1);
    expect(go(30).ways[0].total).toBeGreaterThan(cheap.total);
    // sorted by what it costs in the end
    const { ways } = go(1);
    expect(Math.min(...ways.map((w) => w.total))).toBe(ways[0].total);
  });
  it("shows what finished ones look like, in the game's words", () => {
    const { like, goal } = fromScratch(
      "Sapphire Ring",
      "Rings",
      80,
      "Left ring",
      defaultGloam(),
      (n) => PRICES[n] ?? null,
      1,
    )!;
    expect(goal).toBe(6);
    expect(like).toHaveLength(5);
    for (const lines of like) {
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.length).toBeLessThan(13);
      expect(new Set(lines).size).toBe(lines.length);
    }
  });
  it("knows the bases of a slot", () => {
    expect(basesOf("Ring")).toContain("Sapphire Ring");
    expect(basesOf("Dagger").length).toBeGreaterThan(3);
  });
});

describe("the crafting table", () => {
  it("knows every kind you can wear, and the essences by the same names", () => {
    const { sets, essences, swap } = data("craft") as {
      sets: Array<[string, string[]]>;
      essences: Array<[string, Record<string, number>]>;
      swap: Array<[string, Record<string, number>]>;
    };
    const kinds = new Set(sets.map(([kind]) => kind));
    const lost = Object.keys(ITEM_CLASSES).filter((k) => !kinds.has(k));
    expect(lost).toEqual([]);
    const named = new Set(
      [...essences, ...swap].flatMap(([, on]) => Object.keys(on)),
    );
    // traps aren't in the game's shops or tables yet
    expect([...named].filter((k) => !kinds.has(k))).toEqual(["TrapTool"]);
  });
  it("crafts on shields, which are no weapons", () => {
    const [name] = basesOf("Tower Shield");
    const s = fromScratch(
      name,
      "Tower Shields",
      80,
      "Set I off hand",
      defaultGloam(),
      () => 0.5,
      1,
    )!;
    expect(s.ways.length).toBeGreaterThan(0);
    expect(NOT_WEAPON.test("Crest Shield")).toBe(true);
  });
});

describe("what a base has built in", () => {
  it("puts the base first that adds the most, and leaves the rest in order", () => {
    const adds: Record<string, number> = { C: 0.02, D: 0.05, A: -0.01 };
    const bases = ["A", "B", "C", "D", "E"].map((name) => ({ name }));
    expect(byBuiltIn(bases, (n) => adds[n] ?? 0).map((b) => b.name)).toEqual([
      "D",
      "C",
      "B",
      "E",
      "A",
    ]);
  });
  it("is in the words of the game", () => {
    expect(
      plainLines([
        "-1 Prefix Modifier allowed",
        "{variant:1}Grants Skill: Level (1-20) Blink",
        "{variant:2}Grants Skill: Level (1-20) Wolf Pack",
        "{unscalable}Has +1 to maximum Energy Shield per 2 player levels",
      ]),
    ).toEqual([
      "-1 Prefix Modifier allowed",
      "Has +1 to maximum Energy Shield per 2 player levels",
      "one of these skills: Blink, Wolf Pack",
    ]);
  });
});
