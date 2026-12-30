import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ItemRarity, parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import { priceFromListings } from "@/web/gloam/build";
import {
  compareWith,
  presetOf,
  requestFor,
  stepsFor,
  traitsOf,
} from "@/web/gloam/pricer";
import { toClipboard } from "@/web/gloam/pob";
import { setTiers } from "@/web/gloam/tiers";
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
}

// ---- a made-up market behind the trade site's two calls
let market: Ad[] = [];
let searches: Body[] = [];
vi.mock("@/web/price-check/trade/pathofexile-trade", async (original) => ({
  ...(await original<object>()),
  requestTradeResultList: async (body: Body) => {
    searches.push(body);
    const day =
      (body.query.filters as any).trade_filters?.filters.indexed?.option ===
      "1day";
    const ok = (a: Ad, f: Filter) =>
      f.disabled || (a.has.get(f.id) ?? -Infinity) >= (f.value?.min ?? 0);
    const hits = market
      .filter((a) => !day || a.row.age! <= 24)
      .filter((a) =>
        body.query.stats.every((g: any) =>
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
const MODS: Array<[string, number, number]> = [
  ["+# to maximum Life", 120, 1.3],
  ["+#% to Cold Resistance", 45, 0.8],
  ["+#% to Fire Resistance", 45, 0.8],
  ["+#% to Lightning Resistance", 45, 0.9],
  ["+#% to Chaos Resistance", 27, 1.4],
  ["#% increased Rarity of Items found", 18, 1.7],
  ["+# to maximum Mana", 160, 0.7],
  ["+# to Intelligence", 33, 0.5],
  ["+# to Dexterity", 33, 0.4],
  ["+# to Strength", 33, 0.2],
  ["+# to Accuracy Rating", 400, 0.2],
  ["#% increased Light Radius", 15, 0],
];

function ring(roll: () => number) {
  const pool = [...MODS];
  let worth = 0;
  const lines: string[] = [];
  const n = 3 + Math.floor(roll() * 4);
  for (let i = 0; i < n; i++) {
    const [line, top, pays] = pool.splice(
      Math.floor(roll() * pool.length),
      1,
    )[0];
    const part = 0.25 + 0.75 * roll();
    lines.push(line.replace("#", String(Math.max(1, Math.round(top * part)))));
    worth += pays * part;
  }
  // from about half an exalted for junk to a few hundred for the best
  return { lines, fair: 0.4 * Math.exp(1.45 * worth) };
}
const text = (lines: string[]) =>
  toClipboard({
    rarity: "Rare",
    name: "Test Loop",
    base: "Iron Ring",
    itemLevel: 80,
    sockets: 0,
    defences: [],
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
        title: ["Test Loop", "Iron Ring"],
        rarity: ItemRarity.Rare,
        explicitMods: lines.map((l) => ({ text: l, color: 0 })),
        sockets: [],
      },
    } as PricingResult,
  };
}

const priceOf = async (lines: string[]) => {
  const item = parseClipboard(text(lines))._unsafeUnwrap();
  const got = await compareWith(item, "L");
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
  it("lands near the fair price of most items", async () => {
    const roll = dice(7);
    market = [];
    for (let i = 0; i < 4000; i++) {
      const { lines, fair } = ring(roll);
      const age = roll() * 96;
      // most ask around what it is worth, some dream, a few undersell
      const mood = roll();
      const ask =
        fair *
        (mood < 0.75
          ? 0.75 + roll() * 0.7
          : mood < 0.93
            ? 2 + roll() * 8
            : 0.4 + roll() * 0.3) *
        // what sat for longer was put up in dearer days
        (age > 24 ? 2.5 : 1);
      market.push(ad(i, lines, Math.max(1, Math.round(ask)), age));
    }
    const off: number[] = [];
    let used = 0;
    for (let i = 0; i < 120; i++) {
      const { lines, fair } = ring(roll);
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
    const at = (q: number) => off[Math.floor(off.length * q)];
    // four in five within a factor of two, with nothing leaning either way
    expect(at(0.5)).toBeGreaterThan(0.8);
    expect(at(0.5)).toBeLessThan(1.25);
    expect(at(0.1)).toBeGreaterThan(0.5);
    expect(at(0.9)).toBeLessThan(2);
    expect(used / off.length).toBeLessThan(3);
  }, 120_000);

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

  it("asks for less with each step, and always for the best trait", () => {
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
    const asked = stepsFor(traits).map((s) =>
      requestFor(item, preset, traits, s.share, s.miss),
    );
    const min = (b: Body) =>
      (b.query.stats[0].filters[0] as Filter).value!.min!;
    expect(min(asked[0])).toBeGreaterThan(min(asked[1]));
    for (const b of asked) {
      expect((b.query.stats[0].filters[0] as Filter).id).toBe(traits[0].id);
    }
  });
});
