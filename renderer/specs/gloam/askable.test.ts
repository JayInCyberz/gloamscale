import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import { canAsk, worthAsking } from "@/web/gloam/askable";
import { evaluateFit, priceFromListings } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { withHeadings } from "@/web/gloam/pob";
import { compareWith, presetOf, traitsOf } from "@/web/gloam/pricer";
import { planFor } from "@/web/gloam/quick";

type Body = { query: any };
interface Ad {
  ex: number;
  lines: string[];
  type?: string;
  age?: number;
}
let market: Ad[] = [];
let asked: Body[] = [];
const wants = (b: Body): Array<{ id: string; value?: { min?: number } }> =>
  b.query.stats.flatMap((s: any) => s.filters.filter((f: any) => !f.disabled));
const LIGHTNING = "explicit.stat_3278136794";
const REAPER = "explicit.stat_3148791135";
const has = (a: Ad, id: string) => {
  if (id === LIGHTNING)
    return Number(/Gain (\d+)% .* Lightning/.exec(a.lines[0])?.[1] ?? 0);
  return a.lines.some((l) => l.startsWith("Consume all Power")) ? 1 : 0;
};
vi.mock("@/web/price-check/trade/pathofexile-trade", async (original) => ({
  ...(await original<object>()),
  requestTradeResultList: async (body: Body) => {
    asked.push(body);
    const week =
      body.query.filters.trade_filters.filters.indexed.option !== "1day";
    const hits = market
      .map((a, i) => ({ a, i }))
      .filter(({ a }) => week || (a.age ?? 2) <= 24)
      .filter(({ a }) =>
        wants(body).every((f) => has(a, f.id) >= (f.value?.min ?? 1)),
      )
      .sort((x, y) => x.a.ex - y.a.ex);
    return { id: "Q", total: hits.length, result: hits.map((h) => `${h.i}`) };
  },
  requestResults: async (_: string, ids: string[]) =>
    ids.map((id) => {
      const a = market[Number(id)];
      return {
        id,
        priceAmount: a.ex,
        priceCurrency: "exalted",
        accountName: `s${id}`,
        age: a.age ?? 2,
        isInstantBuyout: true,
        itemLevel: "80",
        corrupted: true,
        displayItem: {
          rarity: "Magic",
          title: ["Prospero's Coin - Reaper"],
          explicitMods: a.lines.map((text) => ({ text })),
        },
      };
    }),
}));

const SOUL =
  "Consume all Power Charges when you enter Stealth to gain equivalent Reaper's Touch";
const gain = (n: number) => `Gain ${n}% of Damage as Extra Lightning Damage`;
const read = (text: string) =>
  parseClipboard(withHeadings(text))._unsafeUnwrap();
const coin = (prefix = gain(7)) =>
  read(`Item Class: Prospero's Coins
Rarity: Magic
Prospero's Coin - Reaper
--------
Item Level: 80
--------
{ Prefix Modifier }
${prefix}
{ Suffix Modifier "Reaper" }
${SOUL}
--------
Corrupted
`);
const plain = (cls: string, rarity: string, name: string, rest = "") =>
  read(`Item Class: ${cls}
Rarity: ${rarity}
${name}
--------
Item Level: 79
${rest}`);
const plan = (i: ReturnType<typeof read>, avg = false, averagesIn = true) =>
  planFor(i, evaluateFit(i, defaultGloam()), avg, false, averagesIn);

beforeAll(async () => {
  setupTests();
  Object.assign(AppConfig("price-check")!, {
    searchStatRange: 10,
    listingType: "securable",
    collapseListings: "api",
  });
  await init("en");
});
beforeEach(() => {
  market = [];
  asked = [];
});
const priced = async () => {
  const got = await compareWith(coin(), "L", 4, true);
  return {
    got,
    price: priceFromListings(
      got.listings.map((l) => ({
        ex: l.priceAmount,
        seller: l.accountName,
        age: l.age,
        instant: true,
        ...got.likes.get(l.id),
      })),
      null,
      Boolean(got.wide),
    ),
  };
};

describe("Prospero's Coins on the market", () => {
  it("asks for the coin by name and both its mods, whatever it is otherwise", async () => {
    market = [6, 7, 8, 7, 7].map((n, i) => ({
      ex: 50 + i,
      lines: [gain(n), SOUL],
    }));
    const { price } = await priced();
    const { query } = asked[0];
    expect(query.type).toBe("Prospero's Coin");
    expect(wants(asked[0]).map((f) => f.id)).toEqual([REAPER, LIGHTNING]);
    expect(wants(asked[0])[0].value?.min).toBeUndefined();
    expect(wants(asked[0])[1].value!.min).toBeCloseTo(5.9);
    expect(JSON.stringify(query.filters)).not.toMatch(
      /category|rarity|corrupted"|ilvl/,
    );
    expect(price!.list).toBeGreaterThan(35);
    expect(price!.list).toBeLessThan(56);
  });
  it("goes by the rare half when no coin has both, not by the cheap ones", async () => {
    market = [
      ...[90, 100, 110].map((ex) => ({ ex, lines: ["+5% x", SOUL] })),
      ...[1, 1, 2, 2].map((ex) => ({ ex, lines: [gain(7), "other"] })),
    ];
    const { price } = await priced();
    expect(price!.mid).toBeGreaterThan(60);
    expect(price!.trust).not.toBe("good");
  });
  it("says a range when only the other half is up", async () => {
    market = [3, 4, 5].map((ex) => ({ ex, lines: [gain(7), "other"] }));
    expect((await priced()).price!.span).toBeDefined();
  });
  it("looks a week back when nobody put one up today", async () => {
    market = [{ ex: 80, lines: [gain(7), SOUL], age: 60 }];
    const { got, price } = await priced();
    expect(got.wide).toBe("week");
    expect(got.listings).toHaveLength(1);
    expect(price).toBeNull();
  });
  it("knows the rare half of a plain copy too", () => {
    const i = read(coin().rawText.replace(/^\{.*\n/gm, ""));
    const [first, second] = traitsOf(i, presetOf(i, "").stats);
    expect([first.id, second.id]).toEqual([REAPER, LIGHTNING]);
    expect(first.pull).toBeGreaterThan(second.pull);
  });
  it("is looked up at once", () => expect(plan(coin())).toBe("search"));
});

describe("what has no average", () => {
  it("is looked up by name, once the averages are in", () => {
    for (const i of [
      plain("Wombgifts", "Currency", "Lavish Wombgift"),
      plain("Trial Coins", "Currency", "Djinn Barya"),
      plain("Augment", "Currency", "Kurgal's Gaze"),
      plain("Expedition Logbooks", "Normal", "Expedition Logbook"),
    ]) {
      expect(plan(i), i.info.refName).toBe("search");
      expect(plan(i, false, false), i.info.refName).not.toBe("average");
    }
    const orb = plain("Stackable Currency", "Currency", "Exalted Orb");
    expect(plan(orb, false, false)).toBe("none");
    expect(plan(orb, true)).toBe("average");
  });
  it("waits for a second press where most bring nothing", () => {
    const relic = plain("Relics", "Magic", "Urn Relic");
    expect(plan(relic)).toBe("none");
    expect(canAsk(relic)).toBe(true);
    const gem = (level: number) =>
      read(`Item Class: Skill Gems
Rarity: Gem
Spark
--------
Spell
Level: ${level} (Max)
--------
Launches sparks
`);
    expect(canAsk(gem(3))).toBe(true);
    expect(worthAsking(gem(3))).toBe(false);
    expect(worthAsking(gem(20))).toBe(true);
  });
  it("leaves out what can't be sold", () => {
    expect(
      canAsk(plain("Stackable Currency", "Currency", "Exotic Coinage")),
    ).toBe(false);
  });
});
