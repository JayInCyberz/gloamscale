import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ItemRarity, parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import { whiteBase, whiteBasis, whitePitch } from "@/web/gloam/bases";
import { evaluateFit, priceFromListings, verdict } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { compareWith } from "@/web/gloam/pricer";
import { planFor } from "@/web/gloam/quick";
import { setTiers } from "@/web/gloam/tiers";
import {
  fitSearch,
  pointsOf,
  USUAL_LIMIT,
} from "@/web/price-check/trade/complexity";

/* eslint-disable @typescript-eslint/no-explicit-any */
let sent: any[] = [];
let left: string[][] = [];
/** level, price */
let market: Array<[number, number]> = [];
vi.mock("@/web/price-check/trade/pathofexile-trade", async (original) => ({
  ...(await original<object>()),
  requestTradeResultList: async (full: any) => {
    const fitted = fitSearch(full);
    expect(pointsOf(fitted.body)).toBeLessThanOrEqual(USUAL_LIMIT);
    sent.push(fitted.body.query);
    left.push(fitted.left);
    const min =
      (fitted.body.query.filters as any).type_filters.filters.ilvl?.min ?? 0;
    const hits = market
      .map(([level, ex], i) => ({ level, ex, id: `${i}` }))
      .filter((l) => l.level >= min)
      .sort((a, b) => a.ex - b.ex);
    return { id: "Q", total: hits.length, result: hits.map((h) => h.id) };
  },
  requestResults: async (_: string, ids: string[]) =>
    ids.map((id) => ({
      id,
      itemLevel: String(market[+id][0]),
      age: 3,
      relativeDate: "",
      priceAmount: market[+id][1],
      priceCurrency: "exalted",
      isMine: false,
      isInstantBuyout: true,
      accountName: `s${id}`,
      displayItem: {
        title: ["Heavy Belt"],
        rarity: ItemRarity.Normal,
        sockets: [],
      },
    })),
}));

const belt = (base: string, level: number, more = "") =>
  parseClipboard(
    `Item Class: Belts\nRarity: Normal\n${base}\n--------\nRequires: Level 50\n--------\nItem Level: ${level}\n--------\n{ Implicit Modifier }\n25(20-30)% increased Stun Threshold (implicit)${more}`,
  )._unsafeUnwrap();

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
  left = [];
});

describe("white bases", () => {
  const plan = (i: ReturnType<typeof belt>) =>
    planFor(i, evaluateFit(i, defaultGloam()), false);
  const price = async (i: ReturnType<typeof belt>) => {
    const got = await compareWith(i, "L");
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
      ),
    };
  };

  it("looks the wanted ones up by itself, at any level", () => {
    expect(plan(belt("Heavy Belt", 52))).toBe("search");
    expect(plan(belt("Utility Belt", 60))).toBe("search");
    expect(plan(belt("Rawhide Belt", 82))).toBe("search");
    expect(plan(belt("Rawhide Belt", 20))).toBe("none");
  });

  it("says why they sell, and to leave them white", () => {
    expect(whitePitch(belt("Heavy Belt", 60))!.why).toMatch(/Headhunter/);
    expect(whitePitch(belt("Utility Belt", 60))!.why).toMatch(/Mageblood/);
    const spoiled = belt("Heavy Belt", 60, "\n--------\nCorrupted");
    expect(spoiled.isCorrupted).toBeTruthy();
    expect(whiteBase(spoiled)!.chance).toBe(null);
  });

  it("counts one socket as one socket", () => {
    const item = belt("Heavy Belt", 60);
    const base = { chance: null, quality: 0, level: 0, wanted: true };
    expect(whiteBasis(item, { ...base, sockets: 1 })).toContain("1 socket");
    expect(whiteBasis(item, { ...base, sockets: 2 })).toContain("2 sockets");
  });

  it("compares white with white, and keeps item level out of it where it doesn't matter", async () => {
    market = [
      [50, 9],
      [61, 10],
      [66, 10],
      [70, 11],
      [79, 12],
      [82, 14],
    ];
    const { price: p, got } = await price(belt("Heavy Belt", 62));
    expect(sent).toHaveLength(1);
    expect(sent[0].type).toBe("Heavy Belt");
    expect(sent[0].stats).toBeUndefined();
    expect(sent[0].filters.type_filters.filters).toEqual({
      rarity: { option: "normal" },
    });
    expect(sent[0].filters.trade_filters.filters.indexed.option).toBe("1day");
    expect(got.basis).toEqual(["white Heavy Belt", "any item level"]);
    expect(p!.list).toBeGreaterThan(7);
    expect(p!.list).toBeLessThan(12);
    const item = belt("Heavy Belt", 62);
    const fit = evaluateFit(item, defaultGloam());
    const v = verdict(item, fit, p, null, 2, true);
    expect(v.kind).toBe("SELL");
    expect(v.why).toMatch(/Orbs of Chance/);
  });

  it("asks for the item level first where it matters, then wider", async () => {
    market = [
      [82, 30],
      [82, 32],
      [60, 1],
      [61, 1],
      [62, 1],
    ];
    const { price: p } = await price(belt("Rawhide Belt", 82));
    expect(
      sent.map((q) => q.filters.type_filters.filters.ilvl?.min ?? 0),
    ).toEqual([82, 0]);
    // the low ones pull it down a little, but don't set it
    expect(p!.list).toBeGreaterThan(4);
  });

  it("does not call a base nobody sells worth listing", () => {
    const item = belt("Rawhide Belt", 82);
    const fit = evaluateFit(item, defaultGloam());
    expect(verdict(item, fit, null, null, 2, true).kind).toBe("SKIP");
    const heavy = belt("Heavy Belt", 82);
    expect(
      verdict(heavy, evaluateFit(heavy, defaultGloam()), null, null, 2, true)
        .kind,
    ).toBe("SELL");
  });
});
