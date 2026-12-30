import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import {
  asksFor,
  compareWith,
  presetOf,
  requestFor,
  traitsOf,
} from "@/web/gloam/pricer";
import { setTiers } from "@/web/gloam/tiers";
import {
  checkFor,
  fitSearch,
  pointsOf,
  USUAL_LIMIT,
} from "@/web/price-check/trade/complexity";
import {
  RATE_LIMIT_RULES,
  readAnswer,
  whyFailed,
} from "@/web/price-check/trade/common";
import { requestTradeResultList } from "@/web/price-check/trade/pathofexile-trade";
import { Host } from "@/web/background/IPC";

const boots = readFileSync("specs/gloam/items/pain-spark.txt", "utf8");
const refusal = {
  error: {
    code: 2,
    message:
      "Query is too complex. Please reduce the amount of filters used.\nLogging in will increase this limit.",
  },
};

vi.mock("@/web/price-check/trade/common", async (original) => ({
  ...(await original<object>()),
  getTradeEndpoint: () => "www.pathofexile.com",
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
let limit = 50;
let sent: any[] = [];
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
beforeEach(() => {
  sent = [];
  RATE_LIMIT_RULES.SEARCH.clear();
  RATE_LIMIT_RULES.FETCH.clear();
  vi.spyOn(Host, "proxy").mockImplementation(async (url, init) => {
    if (!String(url).includes("/search/")) return new Response('{"result":[]}');
    const body = JSON.parse(init!.body as string);
    sent.push(body);
    return pointsOf(body) > limit
      ? new Response(JSON.stringify(refusal), { status: 400 })
      : new Response(
          JSON.stringify({ id: `Q${sent.length}`, result: [], total: 0 }),
        );
  });
});

const full = (over: object = {}): any => ({
  query: {
    status: { option: "securable" },
    stats: [
      {
        type: "and",
        filters: [
          { id: "explicit.stat_1", value: { min: 30 } },
          { id: "explicit.stat_2", value: { min: 20, max: undefined } },
          { id: "explicit.stat_3", value: {} },
          { id: "explicit.stat_4", value: {}, disabled: true },
        ],
      },
    ],
    filters: {
      type_filters: {
        filters: {
          category: { option: "armour.boots" },
          rarity: { option: "nonunique" },
        },
      },
      misc_filters: {
        filters: {
          corrupted: { option: "false" },
          mirrored: { option: "false" },
          sanctified: { option: "false" },
        },
      },
      ...over,
    },
  },
  sort: { price: "asc" },
});

describe("searches within the trade site's limit", () => {
  it("counts points as measured on the site", () => {
    const { body } = fitSearch(full());
    // 10 to start, 10 + 3 x 5 for the mods, 5 + 5 + 5 for the category
    expect(pointsOf(body)).toBe(50);
    expect(body.query.filters).toEqual({
      type_filters: { filters: { category: { option: "armour.boots" } } },
    });
    expect(body.query.stats[0].filters).toHaveLength(3);
  });

  it("leaves a search that fits alone, but for what does nothing", () => {
    const small = {
      query: {
        name: "Mageblood",
        type: "Heavy Belt",
        stats: [{ type: "and", filters: [] }],
        filters: { equipment_filters: { filters: { es: {} } } },
      },
    };
    const { body, left } = fitSearch(small);
    expect(left).toEqual([]);
    expect(body.query).toEqual({ name: "Mageblood", type: "Heavy Belt" });
  });

  it("never sends a number that is not one", () => {
    const odd = full();
    odd.query.stats[0].filters[0].value = { min: NaN };
    expect(JSON.stringify(fitSearch(odd).body)).not.toContain("null");
  });

  it("joins groups instead of paying for each", () => {
    const want = full({
      trade_filters: { filters: { price: { max: 40 } } },
      req_filters: { filters: { lvl: { max: 60 } } },
    });
    want.query.stats.push({
      type: "count",
      value: { min: 1 },
      filters: [{ id: "a" }, { id: "b" }],
    });
    want.query.stats[0].filters.length = 1;
    const { body, left } = fitSearch(want);
    expect(pointsOf(body)).toBeLessThanOrEqual(USUAL_LIMIT);
    expect(body.query.stats).toEqual([
      {
        type: "count",
        value: { min: 2 },
        filters: [
          { id: "explicit.stat_1", value: { min: 30 } },
          { id: "a" },
          { id: "b" },
        ],
      },
    ]);
    expect(left).toContain("price");
  });

  it("keeps the kind of item when several stats fit beside it", () => {
    const res = ["cold", "chaos", "fire", "lightning"].map((id) => ({ id }));
    const plan = {
      query: {
        stats: [
          { type: "count", value: { min: 1 }, filters: res.slice(0, 2) },
          { type: "count", value: { min: 2 }, filters: res },
        ],
        filters: {
          type_filters: {
            filters: {
              category: { option: "armour.helmet" },
              rarity: { option: "nonunique" },
            },
          },
          trade_filters: { filters: { price: { max: 40 } } },
        },
      },
    };
    const { query } = fitSearch(plan).body;
    expect(query.filters.type_filters.filters.category.option).toBe(
      "armour.helmet",
    );
    // the shared ones are asked for once
    expect(query.stats).toEqual([
      {
        type: "count",
        value: { min: 2 },
        filters: res.slice(0, 3).map((f) => ({ id: f.id })),
      },
    ]);
  });

  it("checks on the listings what it could not ask for", () => {
    const want = full({
      trade_filters: { filters: { price: { max: 40 } } },
      req_filters: { filters: { lvl: { max: 60 } } },
    });
    const { left } = fitSearch(want);
    const ok = checkFor(want, left, (n, c) => (c === "divine" ? n * 300 : n));
    const one = (item: object = {}, currency = "exalted") =>
      ok({
        item: { rarity: "Rare", ...item },
        listing: { indexed: "", price: { amount: 5, currency } },
      });
    expect(one()).toBe(true);
    expect(one({ corrupted: true })).toBe(false);
    expect(one({ duplicated: true })).toBe(false);
    expect(one({ rarity: "Unique" })).toBe(false);
    expect(one({}, "divine")).toBe(false);
    const level = (n: string) => ({
      requirements: [{ name: "Level", values: [[n, 0]] }],
    });
    expect(one(level("65"))).toBe(false);
    expect(one(level("60"))).toBe(true);
  });

  it("asks for real boots in ways the site takes", async () => {
    const item = parseClipboard(boots)._unsafeUnwrap();
    const preset = presetOf(item, "L");
    const traits = traitsOf(item, preset.stats);
    for (const a of asksFor(traits, item.category!)) {
      const { body } = fitSearch(
        requestFor(item, preset, a.traits, a.share, a.among),
      );
      expect(pointsOf(body)).toBeLessThanOrEqual(USUAL_LIMIT);
    }
    const found = await compareWith(item, "L");
    expect(sent.length).toBeGreaterThan(1);
    expect(found.listings).toEqual([]);
  });

  it("tries once more, smaller, when the limit has dropped", async () => {
    limit = 35;
    const got = await requestTradeResultList(full(), "L2");
    expect(sent).toHaveLength(2);
    expect(pointsOf(sent[1])).toBeLessThanOrEqual(35);
    expect(got.left!.length).toBeGreaterThan(0);
    // and remembers it
    await requestTradeResultList(full(), "L3");
    expect(sent).toHaveLength(3);
    limit = 50;
  });
});

describe("says what really went wrong", () => {
  const said = async (body: string, status: number) =>
    readAnswer(new Response(body, { status })).then(() => "", whyFailed);
  it.each([
    [JSON.stringify(refusal), 400, /too complex/],
    ['{"error":{"code":2,"message":"Unknown stat"}}', 400, /Unknown stat/],
    ["<html>Checking your browser</html>", 403, /page instead.*403/],
    ["Bad gateway", 502, /having trouble.*502/],
  ])("%s", async (body, status, words) => {
    expect(await said(body, status)).toMatch(words);
  });
  it("tells a dead line, a wait and its own slips apart", () => {
    expect(whyFailed(new TypeError("Failed to fetch"))).toMatch(/connection/);
    expect(whyFailed(new Error("No answer"))).toMatch(/too long/);
    expect(whyFailed(new Error("Retry after 12 seconds"))).toMatch(/12 s/);
    expect(whyFailed(new Error("x is undefined"))).toMatch(/app stumbled/);
  });
});
