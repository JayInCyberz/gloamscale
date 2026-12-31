import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init, ITEM_BY_REF } from "@/assets/data";
import { Host } from "@/web/background/IPC";
import { defaultGloam } from "@/web/gloam/config";
import { CHAOS, DIV, EX, marketsOf } from "@/web/gloam/flips";
import { loadSales, salesOf, soldFor } from "@/web/gloam/reward-prices";
import { runeFit } from "@/web/gloam/rune-fit";

const NAMES = { girt: "Girt's Rune", lone: "Lone Rune", big: "Big Rune" };
type Row = [item: string, units: number, money: string, paid: number];
const feed = (...rows: Row[]) => ({
  markets: (
    [[DIV, 100, EX, 34000], [CHAOS, 1000, EX, 23000], ...rows] as Row[]
  ).map(([a, va, b, vb]) => ({
    league: "Test",
    market_pair: [a, b] as [string, string],
    volume_traded: { [a]: va, [b]: vb },
  })),
});
const hour = (...rows: Row[]) =>
  salesOf(marketsOf(feed(...rows), "Test"), NAMES);

describe("what rewards really sold for", () => {
  it("isn't fooled by the few who pay a whole chaos or divine", () => {
    const h = hour(
      ["girt", 54, EX, 162],
      ["girt", 28, CHAOS, 28],
      ["girt", 4, DIV, 4],
    );
    expect(soldFor("Girt's Rune", [h])).toEqual({
      ex: 3,
      units: 86,
      thin: false,
    });
  });

  it("looks further back for what sells little, and says so", () => {
    const quiet = hour();
    const one = hour(["lone", 1, DIV, 1]);
    const hours = [one, ...Array(10).fill(quiet), hour(["lone", 1, CHAOS, 1])];
    expect(soldFor("Lone Rune", hours)).toEqual({
      ex: 23,
      units: 2,
      thin: true,
    });
    expect(soldFor("Girt's Rune", hours)).toBeNull();
    // plenty sold lately: a price from long ago no longer counts
    const now = Array(4).fill(hour(["big", 50, EX, 500]));
    const then = Array(8).fill(hour(["big", 900, EX, 90000]));
    expect(soldFor("Big Rune", [...now, ...then])?.ex).toBe(10);
  });

  it("asks for each hour once, and lives with an hour that fails", async () => {
    const asked: string[] = [];
    let down = 5;
    vi.spyOn(Host, "proxy").mockImplementation(async (url) => {
      asked.push(String(url));
      return down && asked.length === down
        ? new Response("no", { status: 500 })
        : new Response(JSON.stringify(feed(["girt", 9, EX, 9])));
    });
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(NAMES)));
    expect(await loadSales("Test")).toHaveLength(7);
    down = 0;
    expect(await loadSales("Test")).toHaveLength(12);
    expect(asked).toHaveLength(13);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe("what a rune does for you", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });
  it("counts what you lack and can wear", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 75, cold: 41, lightning: 2, chaos: 16 };
    const fit = (name: string) =>
      runeFit(ITEM_BY_REF("ITEM", name)![0].augment, cfg);
    expect(fit("Greater Storm Rune")?.text).toBe(
      "+18% to Lightning Resistance on armour",
    );
    // lightning is the bigger gap, whatever the priorities say
    expect(fit("Greater Storm Rune")!.points).toBeGreaterThan(
      fit("Greater Glacial Rune")!.points,
    );
    // only for who ignites
    expect(fit("Thane Myrk's Rune of Summer")).toBeNull();
    // fire is at its cap; and a shield rune is no use to daggers
    expect(fit("Greater Desert Rune")?.text ?? "").not.toMatch(/Resistance/);
    expect(fit("Ancient Rune of Dueling")).toBeNull();
    expect(fit("Masterwork Rune")).toBeNull();
  });
});
