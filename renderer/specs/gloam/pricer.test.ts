import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ItemRarity, parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import { priceFromListings } from "@/web/gloam/build";
import { reprice } from "@/web/gloam/reprice";
import {
  asBin,
  asksFor,
  compareAll,
  compareWith,
  presetOf,
  requestFor,
  traitsOf,
} from "@/web/gloam/pricer";
import { nameLine, versus } from "@/web/gloam/versus";
import { addWrong, makeWrong, wrongText } from "@/web/gloam/wrong";
import type { PanelState } from "@ipc/panel";
import { toClipboard } from "@/web/gloam/pob";
import { setTiers } from "@/web/gloam/tiers";
import {
  fitSearch,
  pointsOf,
  USUAL_LIMIT,
} from "@/web/price-check/trade/complexity";
import type {
  createTradeRequest,
  PricingResult,
} from "@/web/price-check/trade/pathofexile-trade";

type Body = ReturnType<typeof createTradeRequest>;
type Filter = { id: string; value?: { min?: number }; disabled?: boolean };
interface Ad {
  row: PricingResult;
  has: Map<string, number>;
  ex: number;
  kind: string;
  /** the same base as yours */
  same: boolean;
}

// ---- a made-up market behind the trade site's two calls
let market: Ad[] = [];
let searches: Body[] = [];
vi.mock("@/web/price-check/trade/pathofexile-trade", async (original) => ({
  ...(await original<object>()),
  requestTradeResultList: async (full: Body) => {
    const { body } = fitSearch(full);
    expect(pointsOf(body)).toBeLessThanOrEqual(USUAL_LIMIT);
    searches.push(body);
    const only = (body.query.filters as any).type_filters?.filters.category;
    const day =
      (body.query.filters as any).trade_filters?.filters.indexed?.option ===
      "1day"
        ? 24
        : 168;
    const ok = (a: Ad, f: Filter) =>
      f.disabled || (a.has.get(f.id) ?? -Infinity) >= (f.value?.min ?? 0);
    // damage has its own box on the site, apart from the mods
    const blade = (body.query.filters as any).equipment_filters?.filters ?? {};
    const inBox = (a: Ad) =>
      Object.entries({
        pdps: "item.physical_dps",
        dps: "item.total_dps",
      }).every(
        ([box, id]) =>
          (a.has.get(id) ?? Infinity) >= (blade[box]?.min ?? -Infinity),
      );
    const hits = market
      .filter(inBox)
      .filter((a) => !body.query.type || (a.same && a.kind === kind))
      .filter((a) => !only || a.kind === kind)
      .filter((a) => a.row.age! <= day)
      .filter((a) =>
        (body.query.stats ?? []).every((g: any) =>
          g.type === "count"
            ? g.filters.filter((f: Filter) => ok(a, f)).length >= g.value.min
            : g.filters.every((f: Filter) => ok(a, f)),
        ),
      )
      .sort((a, b) => a.ex - b.ex);
    return {
      id: "Q",
      total: hits.length,
      result: hits.slice(0, 100).map((h) => h.row.id),
    };
  },
  requestResults: async (_: string, ids: string[]) =>
    ids.map((id) => market.find((a) => a.row.id === id)!.row),
}));

/** the same dice every run */
function dice(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// line, most it rolls, what the made-up buyers pay for a full roll. The app
// doesn't know these numbers, and they are not its own weights.
type Line = [string, number, number];
const RES: Line[] = [
  ["+#% to Cold Resistance", 45, 0.8],
  ["+#% to Fire Resistance", 45, 0.8],
  ["+#% to Lightning Resistance", 45, 0.9],
  ["+#% to Chaos Resistance", 27, 1.4],
];
const ATTR: Line[] = [
  ["+# to Intelligence", 33, 0.4],
  ["+# to Dexterity", 33, 0.4],
  ["+# to Strength", 33, 0.2],
];
const KINDS: Record<string, { base: string; mods: Line[] }> = {
  ring: {
    base: "Iron Ring",
    mods: [
      ["+# to maximum Life", 120, 1.3],
      ...RES,
      ...ATTR,
      ["#% increased Rarity of Items found", 18, 1.7],
      ["+# to maximum Mana", 160, 0.7],
      ["+# to Accuracy Rating", 400, 0.2],
      ["#% increased Light Radius", 15, 0],
    ],
  },
  boots: {
    base: "Rough Greaves",
    mods: [
      ["#% increased Movement Speed", 35, 2.2],
      ["+# to maximum Life", 150, 1.2],
      ...RES,
      ...ATTR,
      ["+# to maximum Mana", 90, 0.3],
      ["#% increased Stun Threshold", 50, 0.1],
    ],
  },
  amulet: {
    base: "Crimson Amulet",
    mods: [
      ["+# to Level of all Melee Skills", 3, 2.4],
      ["+# to Spirit", 50, 1.8],
      ["+# to maximum Life", 120, 1],
      ["#% increased Critical Damage Bonus", 39, 1.2],
      ["#% increased Rarity of Items found", 18, 1.2],
      ...RES,
      ...ATTR,
      ["+# to maximum Mana", 160, 0.5],
      ["#% increased Light Radius", 15, 0],
    ],
  },
  dagger: {
    base: "Simple Dagger",
    mods: [
      ["#% increased Physical Damage", 170, 0],
      ["Adds # to # Physical Damage", 30, 0],
      ["Adds # to # Cold Damage", 50, 0],
      ["#% increased Attack Speed", 28, 0.2],
      ["+#% to Critical Hit Chance", 5, 1],
      ["+#% to Critical Damage Bonus", 39, 0.8],
      ["+# to Level of all Melee Skills", 5, 1.6],
      ["+# to Dexterity", 33, 0.2],
      ["+# to Accuracy Rating", 500, 0.2],
      ["#% increased Light Radius", 15, 0],
    ],
  },
};

let kind = "ring";
/** one in how many has the same base as yours */
let commonBase = 12;
/** worth in the made-up market */
function piece(roll: () => number) {
  const pool = [...KINDS[kind].mods];
  let worth = 0;
  const lines: string[] = [];
  const n = 3 + Math.floor(roll() * 4);
  for (let i = 0; i < n; i++) {
    const [line, top, pays] = pool.splice(
      Math.floor(roll() * pool.length),
      1,
    )[0];
    const part = 0.25 + 0.75 * roll();
    const v = Math.max(1, Math.round(top * part));
    // two numbers: about half and half more
    lines.push(
      line.includes("# to #")
        ? line
            .replace("#", String(Math.ceil(v * 0.7)))
            .replace("#", String(Math.ceil(v * 1.3)))
        : line.replace("#", String(v)),
    );
    worth += pays * part;
  }
  // a blade is bought for what it hits for, not for the single lines
  if (kind === "dagger") {
    const { phys, cold } = swing(lines);
    worth += Math.log((phys + 0.8 * cold) / 80) * 1.6;
  }
  return { lines, fair: 0.4 * Math.exp(1.45 * worth) };
}
/** a dagger's own numbers, as the game works them out from its mods */
function swing(lines: string[]) {
  const n = (re: RegExp) =>
    lines.flatMap((l) => re.exec(l)?.slice(1).map(Number) ?? []);
  const [lo = 0, hi = 0] = n(/^Adds (\d+) to (\d+) Physical/);
  const [cold1 = 0, cold2 = 0] = n(/^Adds (\d+) to (\d+) Cold/);
  const inc = 1 + (n(/^(\d+)% increased Physical/)[0] ?? 0) / 100;
  const aps = 1.6 * (1 + (n(/^(\d+)% increased Attack Speed/)[0] ?? 0) / 100);
  const phys = [Math.round((25 + lo) * inc), Math.round((45 + hi) * inc)];
  return {
    text: [
      `Physical Damage: ${phys.join("-")}`,
      ...(cold2 ? [`Cold Damage: ${cold1}-${cold2}`] : []),
      `Critical Hit Chance: ${(10 + (n(/^\+(\d+)% to Critical Hit Chance/)[0] ?? 0)).toFixed(2)}%`,
      `Attacks per Second: ${aps.toFixed(2)}`,
    ],
    phys: ((phys[0] + phys[1]) / 2) * aps,
    cold: ((cold1 + cold2) / 2) * aps,
  };
}
const text = (lines: string[]) =>
  toClipboard({
    rarity: "Rare",
    name: "Test Loop",
    base: KINDS[kind].base,
    itemLevel: 80,
    sockets: 0,
    defences: kind === "dagger" ? swing(lines).text : [],
    implicits: [],
    runes: [],
    enchants: [],
    explicits: lines.map((line) => ({ line })),
    corrupted: false,
  })!;

function ad(id: number, lines: string[], ex: number, age: number): Ad {
  const item = parseClipboard(text(lines))._unsafeUnwrap();
  const has = new Map<string, number>();
  for (const f of presetOf(item, "L").stats) {
    if (f.roll) has.set(f.tradeId[0], f.roll.value);
  }
  return {
    ex,
    kind,
    same: id % commonBase === 0,
    has,
    row: {
      id: `ad${id}`,
      itemLevel: "80",
      age,
      relativeDate: "",
      priceAmount: ex,
      priceCurrency: "exalted",
      isMine: false,
      hasNote: true,
      isInstantBuyout: true,
      accountName: `seller${id}`,
      accountStatus: "online",
      ign: "",
      displayItem: {
        title: ["Test Loop", KINDS[kind].base],
        rarity: ItemRarity.Rare,
        nameBlock:
          kind === "dagger"
            ? [
                {
                  text: "item.physical_dps",
                  // the site shows it at 20% quality
                  value: swing(lines).phys * 1.2,
                  color: 0,
                },
                {
                  text: "item.total_dps",
                  value: swing(lines).phys * 1.2 + swing(lines).cold,
                  color: 0,
                },
                {
                  text: "item.elemental_dps",
                  value: swing(lines).cold,
                  color: 0,
                },
              ]
            : [],
        explicitMods: lines.map((l) => ({ text: l, color: 0 })),
        sockets: [],
      },
    } as PricingResult,
  };
}

const priceOf = async (lines: string[], widen = false) => {
  const item = parseClipboard(text(lines))._unsafeUnwrap();
  const got = await compareWith(item, "L", 4, widen);
  return {
    got,
    price: priceFromListings(
      got.listings.map((l) => ({
        ex: l.priceAmount,
        seller: l.accountName,
        age: l.age,
        instant: l.isInstantBuyout,
        ...got.likes.get(l.id),
      })),
      null,
      Boolean(got.wide),
    ),
  };
};

beforeAll(async () => {
  setupTests();
  Object.assign(AppConfig("price-check")!, {
    searchStatRange: 10,
    listingType: "securable",
    collapseListings: "api",
  });
  await init("en");
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});

describe("prices against a made-up market", () => {
  beforeEach(() => {
    kind = "ring";
  });

  it.each(
    Object.keys(KINDS).flatMap((k) => [[k, 12] as const, [k, 150] as const]),
  )(
    "lands near the fair price of most: %s, one in %i with its base",
    async (what, common) => {
      commonBase = common;
      const roll = dice(7);
      market = [];
      const others = Object.keys(KINDS).filter((k) => k !== what);
      for (let i = 0; market.length < 9000; i++) {
        // half the market is something else
        kind = market.length < 4500 ? what : others[i % others.length];

        const { lines, fair } = piece(roll);
        const age = roll() * 48;
        // most ask around what it is worth, some dream, a few undersell
        const mood = roll();
        const over =
          mood < 0.75
            ? 0.75 + roll() * 0.7
            : mood < 0.93
              ? 2 + roll() * 8
              : 0.4 + roll() * 0.3;
        // the good deals are gone within hours, the dear ones sit
        if (roll() > Math.exp(-age * 0.12 * over ** -2.5)) continue;
        // what sat for longer was put up in dearer days
        const ask = fair * over * (age > 24 ? 2.5 : 1);
        market.push(ad(i, lines, Math.max(1, Math.round(ask)), age));
      }
      kind = what;
      const off: number[] = [];
      let used = 0;
      // blades vary the most, so 80 of them say too little
      for (let i = 0; i < (what === "dagger" ? 300 : 80); i++) {
        const { lines, fair } = piece(roll);
        if (fair < 3) continue;
        searches = [];
        const { price } = await priceOf(lines);
        for (const b of searches) {
          expect(JSON.stringify(b)).toContain('"indexed":{"option":"1day"}');
        }
        used += searches.length;
        if (price) off.push(price.list / fair);
      }
      off.sort((a, b) => a - b);
      const near = off.filter((x) => x > 0.5 && x < 2).length / off.length;
      // too few of the same blade to compare, so it asks a bit too little
      const rareBlade = what === "dagger" && common > 100;
      // most within a factor of two, leaning neither way by much
      expect(near).toBeGreaterThan(0.7);
      expect(off[off.length >> 1]).toBeGreaterThan(rareBlade ? 0.65 : 0.8);
      expect(off[off.length >> 1]).toBeLessThan(1.35);
      expect(used / off.length).toBeLessThan(2.2);
    },
    120_000,
  );

  it("does not price a decent item off a few dear ones", async () => {
    // what went wrong before: strict matches at 125, near copies at 1
    const mine = ["+80 to maximum Life", "+30% to Cold Resistance"];
    market = [
      ...[125, 130].map((ex, i) =>
        ad(i, ["+95 to maximum Life", "+40% to Cold Resistance"], ex, 5),
      ),
      ...[1, 1, 1, 2, 2, 2].map((ex, i) =>
        ad(9 + i, ["+66 to maximum Life", "+27% to Cold Resistance"], ex, 5),
      ),
      ad(20, mine, 500, 60),
    ];
    const { price, got } = await priceOf(mine);
    expect(got.listings.map((l) => l.priceAmount)).not.toContain(500);
    expect(price!.list).toBeLessThan(4);
  });

  it("asks for something else with each search, within the site's limit", () => {
    const item = parseClipboard(
      text([
        "+110 to maximum Life",
        "+40% to Cold Resistance",
        "+25% to Chaos Resistance",
        "15% increased Rarity of Items found",
        "+30 to Intelligence",
      ]),
    )._unsafeUnwrap();
    const preset = presetOf(item, "L");
    const traits = traitsOf(item, preset.stats);
    expect(traits.length).toBeGreaterThanOrEqual(4);
    const sent = asksFor(traits, item.category!).map((a) => {
      const { body, left } = fitSearch(
        requestFor(item, preset, a.traits, a.share, a.among),
      );
      expect(pointsOf(body)).toBeLessThanOrEqual(USUAL_LIMIT);
      // the mods asked for all fit, and so does "in the past day"
      expect(left.filter((id) => /stat_|pseudo/.test(id))).toEqual([]);
      expect(JSON.stringify(body)).toContain('"indexed":{"option":"1day"}');
      return JSON.stringify(body);
    });
    expect(sent.length).toBeLessThanOrEqual(4);
    expect(new Set(sent).size).toBe(sent.length);
  });
});

// Jay's Eagle Clasp, 2027-01-01: 5,376 amulets with spirit and resistance, the
// cheapest at 1 to 3 exalted, and the app said "Lower to 2 exalted"
describe("one good amulet among thousands of cheap ones", () => {
  const mine = [
    "+42 to Spirit",
    "50% increased Armour",
    "16% increased Evasion Rating",
    "+35% to Cold Resistance",
    "+35% to Fire Resistance",
    "+22 to all Attributes",
  ];
  const bin = () => {
    kind = "amulet";
    commonBase = 1;
    const roll = dice(3);
    return Array.from({ length: 400 }, (_, i) =>
      ad(
        i,
        [
          `+${37 + Math.floor(roll() * 7)} to Spirit`,
          `+${26 + Math.floor(roll() * 8)}% to Cold Resistance`,
          `+${26 + Math.floor(roll() * 8)}% to Fire Resistance`,
        ],
        1 + Math.floor(i / 130),
        1 + roll() * 5,
      ),
    );
  };
  const rates = { chaos: 17.9, divine: 347 };
  const fiveDivine = { amount: 5, currency: "divine", ex: 5 * 347 };

  it("goes by the ones at its own tiers", async () => {
    market = [
      ...bin(),
      ...[60, 70, 75, 90].map((ex, i) => ad(1000 + i, mine, ex, 3 + i)),
    ];
    searches = [];
    const { price, got } = await priceOf(mine, true);
    // at the start of its tiers, not at a share of the number
    expect(JSON.stringify(searches[0])).toContain('"min":38');
    expect(got.peers).toMatchObject({ count: 4 });
    expect(price!.list).toBeGreaterThan(45);
    expect(price!.list).toBeLessThanOrEqual(60);
    expect(price!.span).toBeUndefined();
  });

  it("gives a range, not the price of the cheap ones, when it is alone", async () => {
    market = bin();
    const { price, got } = await priceOf(mine, true);
    expect(got.peers!.count).toBe(0);
    expect(price!.trust).toBe("thin");
    const [low, high] = price!.span!;
    expect(low).toBeGreaterThan(3);
    expect(high).toBeGreaterThan(low);
    const said = reprice(fiveDivine, price, [{ ex: 2, seller: "a" }], rates);
    expect(said.label).toBe("No fair match");
    const fair = { amount: 12, currency: "exalted", ex: (low + high) / 2 };
    expect(reprice(fair, price, [], rates).move).toBe("leave");
  });

  it.each(["amulet", "boots", "dagger"])(
    "good ones come out near their worth in a crowd: %s",
    async (what) => {
      kind = what;
      commonBase = 6;
      const roll = dice(7);
      market = [];
      for (let i = 0; market.length < 14_000; i++) {
        const { lines, fair } = piece(roll);
        const over = roll() < 0.8 ? 0.75 + roll() * 0.7 : 2 + roll() * 8;
        const floor = 1 + Math.floor(roll() * 3);
        const ask = Math.max(floor, Math.round(fair * over));
        market.push(ad(i, lines, ask, roll() * 24));
      }
      const off: number[] = [];
      while (off.length < 40) {
        const { lines, fair } = piece(roll);
        if (fair < 20) continue;
        const { price } = await priceOf(lines, true);
        if (price) off.push(price.list / fair);
      }
      off.sort((a, b) => a - b);
      expect(off[20]).toBeGreaterThan(0.7);
      expect(off[20]).toBeLessThan(1.4);
    },
    60_000,
  );

  it("reads a page of only weaker ones as the cheap end, too", () => {
    const weak = new Map(
      Array.from({ length: 10 }, (_, i) => [
        `${i}`,
        { like: 0.6, asGood: false, more: -8 },
      ]),
    );
    expect([...asBin(weak).values()].every((l) => l.reach === 0)).toBe(true);
    weak.set("near", { like: 0.9, asGood: false, more: -1 });
    expect(asBin(weak)).toBe(weak);
  });
});

describe("when nothing like it is up", () => {
  const thin = (what: string, roll: () => number) => {
    kind = what;
    market = [];
    for (let j = 0; j < 12; j++) {
      const { lines, fair } = piece(roll);
      const ask = Math.max(1, Math.round(fair * (0.75 + roll() * 0.7)));
      market.push(ad(j, lines, ask, roll() * 48));
    }
  };

  it.each(Object.keys(KINDS))(
    "still gets near with weaker ones: %s",
    async (what) => {
      const roll = dice(11);
      const off: number[] = [];
      for (let i = 0; i < 300; i++) {
        thin(what, roll);
        const { lines, fair } = piece(roll);
        if (fair < 3) continue;
        searches = [];
        const { price, got } = await priceOf(lines, true);
        if (!got.wide) continue;
        expect(searches.length).toBeLessThanOrEqual(5);
        // older ones are shown, but nothing is priced by them
        if (got.wide === "week") expect(price).toBeNull();
        else off.push(price!.list / fair);
      }
      off.sort((a, b) => a - b);
      expect(off.length).toBeGreaterThan(5);
      expect(off[off.length >> 1]).toBeGreaterThan(0.5);
      expect(off[off.length >> 1]).toBeLessThan(2);
    },
    120_000,
  );

  const mine = [
    "+115 to maximum Life",
    "+42% to Cold Resistance",
    "+25% to Chaos Resistance",
  ];
  const weaker = ["+75 to maximum Life", "+29% to Cold Resistance"];

  it("goes wider only then, and only when asked to", async () => {
    kind = "ring";
    market = [ad(1, weaker, 5, 3), ad(2, weaker, 6, 4), ad(3, weaker, 7, 6)];
    searches = [];
    expect((await priceOf(mine)).got.wide).toBeUndefined();
    const before = searches.length;
    const { got, price } = await priceOf(mine, true);
    expect(got.wide).toBe("mods");
    expect(got.listings.length).toBe(3);
    expect(price!.list).toBeGreaterThan(7);
    // two for close ones, then straight to the wider one
    expect(searches.length - before).toBe(3);

    // one good match is up: no reason to look further
    market.push(ad(4, mine, 40, 2));
    searches = [];
    expect((await priceOf(mine, true)).got.wide).toBeUndefined();
    expect(searches.length).toBe(before);
  });

  it("shows older ones without pricing by them", async () => {
    kind = "ring";
    market = [ad(1, weaker, 5, 70)];
    const { got, price } = await priceOf(mine, true);
    expect(got.wide).toBe("week");
    expect(got.listings.length).toBe(1);
    expect(price).toBeNull();
    market = [];
    expect((await priceOf(mine, true)).got.wide).toBeUndefined();
  });

  it("puts yours beside the nearest, line by line", async () => {
    kind = "ring";
    const better = [
      "+119 to maximum Life",
      "+45% to Cold Resistance",
      "+27% to Chaos Resistance",
      "+44% to Fire Resistance",
    ];
    const item = parseClipboard(text(mine))._unsafeUnwrap();
    const preset = presetOf(item, "L");
    const list = [ad(1, weaker, 5, 3), ad(2, better, 80, 4)].map((a) => a.row);
    const likes = compareAll(item, preset, traitsOf(item, preset.stats), list);
    const got = versus(
      item,
      list,
      likes,
      "mods",
      (n) => n,
      (n) => `${n} ex`,
    )!;
    expect(got.cols.map((c) => [c.price, c.side])).toEqual([
      ["5 ex", "weaker"],
      ["80 ex", "better"],
    ]);
    const row = (name: string) => got.rows.find((r) => r.name === name)!;
    expect(row("Chaos Resistance")).toEqual({
      name: "Chaos Resistance",
      mine: "25%",
      cells: [
        { text: "none", off: "+25", side: "ahead" },
        { text: "27%", off: "−2", side: "behind" },
      ],
    });
    expect(row("Fire Resistance").mine).toBe("none");
    expect(row("Maximum Life").cells[0].off).toBe("+40");
    expect(got.say).toBe(
      "1 weaker asks 5 ex, 1 better asks 80 ex. Yours belongs in between.",
    );
  });

  it("names lines the way people do", () => {
    expect(nameLine("#% increased Movement Speed")).toEqual({
      name: "Movement Speed",
      unit: "%",
    });
    expect(nameLine("Adds # to # Cold Damage").name).toBe("Added Cold Damage");
    expect(nameLine("# to Level of all Melee Skills").name).toBe(
      "Level of all Melee Skills",
    );
  });

  it("collects a wrong price without the sellers", () => {
    const state = {
      item: { text: "Item Class: Rings\nRarity: Rare" },
      label: "List it",
      price: "3 chaos",
      range: "24 h average 40 ex",
      deal: { trust: "thin" },
      basis: ["cold res"],
      versus: { wide: "mods" },
      rows: [
        { price: "12 ex", age: "3h", like: 0.8, better: false, mine: false },
        { price: "9 ex", age: "1h", like: 1, better: true, mine: true },
      ].map((r) => ({ ...r, seller: "Someone#1234", same: "", old: false })),
    } as unknown as PanelState;
    const one = makeWrong(state, "30 chaos", "L", 0);
    const text = wrongText(addWrong([one], one), "1.43.0", []);
    expect(text).toContain("Sells for: 30 chaos");
    expect(text).toContain("Listings: 12 ex, 3h, 80% alike\n".trim());
    expect(text).toContain("Wider search: mods");
    expect(text).toContain("wrong prices: 1");
    expect(text).not.toContain("Someone");
    expect(text).not.toContain("9 ex");
  });
});
