import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { AppConfig } from "@/web/Config";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { wornFrom } from "@/web/gloam/build";
import { toClipboard } from "@/web/gloam/pob";
import { isWorn } from "@/web/gloam/quick";
import { Cache } from "@/web/price-check/trade/Cache";
import {
  adjustRateLimits,
  breakUntil,
  hearNews,
  preventQueueCreation,
  RATE_LIMIT_RULES,
  sayWait,
  searchesLeft,
  whyFailed,
} from "@/web/price-check/trade/common";
import { kindOf, TradeLimit } from "../../../main/src/trade-limit";

const SEARCH = RATE_LIMIT_RULES.SEARCH;
const site = (state: string, rule = "ip") => ({
  "x-rate-limit-rules": rule,
  [`x-rate-limit-${rule}`]: "5:10:60,15:60:300,30:300:1800",
  [`x-rate-limit-${rule}-state`]: state,
});
const blocked = () => {
  try {
    preventQueueCreation([{ count: 1, limiters: SEARCH }]);
    return "";
  } catch (e) {
    return whyFailed(e);
  }
};

beforeAll(async () => {
  setupTests();
  await init("en");
});
beforeEach(() => {
  vi.useFakeTimers();
  AppConfig<PriceCheckWidget>("price-check")!.apiLatencySeconds = 2;
  AppConfig().gloam.leaveRoom = 1 / 3;
  SEARCH.clear();
  breakUntil.value = 0;
});
afterEach(() => vi.useRealTimers());

describe("the trade site's allowance", () => {
  it("stops before the edge, so the game's market still works", () => {
    adjustRateLimits(SEARCH, new Headers(site("1:10:0,1:60:0,19:300:0")));
    expect(searchesLeft(SEARCH)).toEqual({ left: 1, of: 20, kept: 10 });
    expect(blocked()).toBe("");
    adjustRateLimits(SEARCH, new Headers(site("1:10:0,1:60:0,20:300:0")));
    expect(searchesLeft(SEARCH)!.left).toBe(0);
    expect(blocked()).toMatch(/^No search free for 5:02 min/);
    AppConfig().gloam.leaveRoom = 0;
    expect(searchesLeft(SEARCH)).toEqual({ left: 10, of: 30, kept: 0 });
    expect(blocked()).toBe("");
  });

  it("counts searches made in the game, also past its own share", () => {
    adjustRateLimits(SEARCH, new Headers(site("1:10:0,1:60:0,2:300:0")));
    adjustRateLimits(SEARCH, new Headers(site("1:10:0,2:60:0,28:300:0")));
    AppConfig().gloam.leaveRoom = 0;
    expect(searchesLeft(SEARCH)!.left).toBe(2);
  });

  it("takes over what another page asked, less the time since", () => {
    const at = Date.now() - 100_000;
    hearNews({
      kind: "SEARCH",
      headers: site("3:10:0,8:60:0,18:300:0"),
      wait: 0,
      at,
    });
    // the minute is over, the five minutes are not
    expect([...SEARCH].map((l) => l.stack.length)).toEqual([0, 0, 18]);
    vi.advanceTimersByTime(203_000);
    expect(searchesLeft(SEARCH)!.left).toBe(10);
  });

  it("keeps to a break another page or the game ran into", () => {
    const now = Date.now();
    hearNews({ kind: "FETCH", headers: {}, wait: 101, at: now });
    expect(blocked()).toBe("The trade site wants a 1:41 min break.");
    breakUntil.value = 0;
    adjustRateLimits(SEARCH, new Headers(site("1:10:0,1:60:40,1:300:0")));
    expect(blocked()).toBe("The trade site wants a 40 s break.");
  });

  it("goes by the fuller of two equal limits", () => {
    const both = {
      ...site("1:10:0,1:60:0,2:300:0"),
      ...site("1:10:0,1:60:0,12:300:0", "account"),
      "x-rate-limit-rules": "ip,account",
    };
    adjustRateLimits(SEARCH, new Headers(both));
    expect(SEARCH.size).toBe(3);
    expect(searchesLeft(SEARCH)!.left).toBe(8);
  });

  it("says a wait in short", () => {
    expect([900, 90_000, 101_000, 125_000].map(sayWait)).toEqual([
      "1 s",
      "90 s",
      "1:41 min",
      "2:05 min",
    ]);
  });

  it("keeps answers for a while, but not when you ask for newer ones", () => {
    const cache = new Cache();
    cache.set("a", 1, 900);
    vi.advanceTimersByTime(300_000);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("a", 120)).toBeUndefined();
    // set again: the first one's end no longer counts
    cache.set("a", 2, 900);
    vi.advanceTimersByTime(700_000);
    expect(cache.get("a")).toBe(2);
    vi.advanceTimersByTime(200_000);
    expect(cache.get("a")).toBeUndefined();
  });
});

describe("the count in the app itself", () => {
  it("knows trade requests from others", () => {
    expect(kindOf("/api/trade2/search/League%20A")).toBe("SEARCH");
    expect(kindOf("/api/trade2/fetch/a,b?query=q")).toBe("FETCH");
    expect(kindOf("/api/trade2/data/leagues")).toBeUndefined();
  });

  it("tells its own searches from those made elsewhere", () => {
    const limit = new TradeLimit(0);
    limit.sent("SEARCH", 100_000);
    limit.heard("SEARCH", 200, site("1:10:0,1:60:0,4:300:0"), 100_000);
    // it can't know what it asked before it was started
    expect(limit.health).toMatchObject({ used: 4, others: null });
    limit.sent("SEARCH", 390_000);
    limit.sent("FETCH", 390_100);
    const all = { ...site("1:10:0,1:60:0,9:300:0"), "set-cookie": "secret" };
    const news = limit.heard("SEARCH", 200, all, 390_500);
    expect(limit.health).toMatchObject({ used: 9, of: 30, others: 7 });
    expect(JSON.stringify(news)).not.toContain("secret");
    limit.heard("SEARCH", 429, { "retry-after": "101" }, 391_000);
    expect(limit.last.SEARCH!.wait).toBe(101);
  });
});

describe("gear you wear", () => {
  const make = (rarity: string, name: string, base: string, life = 80) =>
    parseClipboard(
      toClipboard({
        rarity,
        name,
        base,
        itemLevel: 80,
        sockets: 0,
        defences: [],
        implicits: [],
        runes: [],
        enchants: [],
        explicits: [{ line: `+${life} to maximum Life` }],
        corrupted: false,
      })!,
    )._unsafeUnwrap();

  it("is known by its name, or by its text", () => {
    const mine = make("Rare", "Gloom Loop", "Iron Ring");
    const { text: _, ...read } = wornFrom(mine, "Left ring");
    expect(isWorn(mine, [read])).toBe(true);
    // changed by crafting, still the same ring
    expect(isWorn(make("Rare", "Gloom Loop", "Iron Ring", 99), [read])).toBe(
      true,
    );
    expect(isWorn(make("Rare", "Doom Loop", "Iron Ring"), [read])).toBe(false);
    expect(isWorn(mine, [{ ...read, name: "x", text: mine.rawText }])).toBe(
      true,
    );
    expect(isWorn(mine, [])).toBe(false);
  });

  it("does not take a second copy of a unique for the one you wear", () => {
    const mine = make("Unique", "Blackheart", "Iron Ring", 25);
    const { text: _, ...read } = wornFrom(mine, "Left ring");
    expect(isWorn(mine, [read])).toBe(true);
    expect(isWorn(make("Unique", "Blackheart", "Iron Ring", 30), [read])).toBe(
      false,
    );
  });
});
