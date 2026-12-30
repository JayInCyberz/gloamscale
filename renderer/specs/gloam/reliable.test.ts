import { beforeAll, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { priceFromListings } from "@/web/gloam/build";
import { earlier, remember } from "@/web/gloam/history";
import { forgetFound, keep, remembered, stale } from "@/web/gloam/quick";
import { toClipboard } from "@/web/gloam/pob";
import {
  heedBreak,
  preventQueueCreation,
} from "@/web/price-check/trade/common";
import { clashing } from "@/web/settings/clashing";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const HOUR = 36e5;
const ask = (ex: number, seller: string, instant = true, age = 5) => ({
  ex,
  seller,
  instant,
  age,
});

describe("price fixing", () => {
  const real = [20, 21, 22, 24, 25].map((ex, i) => ask(ex, `r${i}`));
  it("leaves out a whole group of cheap ones nobody can buy", () => {
    const fixed = [3, 3, 3, 3].map((ex, i) => ask(ex, `f${i}`, false));
    const p = priceFromListings([...fixed, ...real])!;
    expect(p.skipped).toBe(4);
    expect(p.list).toBeGreaterThan(15);
    expect(p.notes.join()).toContain("price fixing");
  });
  it("believes cheap ones that can be bought on the spot", () => {
    const cheap = [3, 3, 3, 3].map((ex, i) => ask(ex, `c${i}`));
    expect(priceFromListings([...cheap, ...real])!.list).toBeLessThan(5);
  });
});

describe("when the trade site can't be asked", () => {
  const make = () =>
    parseClipboard(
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
        explicits: [{ line: "+80 to maximum Life" }],
        corrupted: false,
      })!,
    )._unsafeUnwrap();
  it("goes by an earlier check for a day, then no more", () => {
    const item = make();
    keep(item, { listings: [], modsMatched: null, at: 1 });
    expect(remembered(item, HOUR)).toBe(null);
    expect(stale(item, HOUR)).toMatchObject({ stale: true });
    expect(stale(item, 25 * HOUR)).toBe(null);
    forgetFound();
    expect(stale(item, HOUR)).toBe(null);
  });
  it("keeps the leagues apart", () => {
    let list = remember([], "k", 5, 0, "Standard");
    list = remember(list, "k", 90, HOUR * 2, "Other");
    expect(earlier(list, "k", "Standard")!.ex).toBe(5);
    expect(earlier(list, "k", "Other")).toMatchObject({ ex: 90 });
    expect(earlier(list, "k", "Other")!.before).toBeUndefined();
  });
  it("stays quiet for as long as the site asks", () => {
    vi.useFakeTimers();
    const none = [{ count: 1, limiters: [] }];
    preventQueueCreation(none);
    const no = new Response("", {
      status: 429,
      headers: { "retry-after": "30" },
    });
    expect(() => heedBreak(no)).toThrow("Retry after 30");
    expect(() => preventQueueCreation(none)).toThrow(/Retry after (30|29)/);
    vi.advanceTimersByTime(31_000);
    expect(() => preventQueueCreation(none)).not.toThrow();
    vi.useRealTimers();
  });
});

describe("hotkeys", () => {
  it("names the keys that won't work", () => {
    const said = clashing([
      { name: "Check", key: "Ctrl + Equal" },
      { name: "Screen", key: "Ctrl + Equal" },
      { name: "Panel", key: "Ctrl + F" },
      { name: "None", key: null },
      { name: "Empty", key: null },
    ]);
    expect(said).toHaveLength(2);
    expect(said[0]).toContain("Check and Screen");
    expect(said[1]).toContain("belongs to the game");
  });
});
