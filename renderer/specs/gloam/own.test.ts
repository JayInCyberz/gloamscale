import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  clearOwn,
  ownFor,
  OwnPrice,
  ownRows,
  ownTarget,
  setOwn,
} from "@/web/gloam/own";
import { uniqueStep, whiteStep } from "@/web/gloam/lean";
import { movedSince, rankDrops, stepsOf, tiersFor } from "@/web/gloam/loot";
import { whyPrice } from "@/web/gloam/why";

const item = (text: string) => parseClipboard(text)._unsafeUnwrap();
const of = (text: string) => ownTarget(item(text), "shown name");
const belt = (rarity: string, more = "") =>
  `Item Class: Belts\nRarity: ${rarity}\n${more}Heavy Belt\n--------\nItem Level: 68\n--------\n{ Implicit Modifier }\n25(20-30)% increased Stun Threshold (implicit)`;
const row = (name: string, ex: number, volume = 50) => ({
  name,
  value: ex / 300,
  volume,
  change: 0,
  points: [],
});
const tiers = tiersFor({ divine: 300, chaos: 12 }, 10)!;
const loud = tiers.filter((t) => !t.quiet);
const step = (ex: number) => tiers.findIndex((t) => ex >= t.from);

describe("your own prices", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("knows what a price can go by", () => {
    expect(of(belt("Normal"))).toEqual({
      kind: "white",
      key: "Heavy Belt",
      name: "Heavy Belt",
    });
    expect(
      of(
        "Item Class: Stackable Currency\nRarity: Currency\nVaal Orb\n--------\nStack Size: 3/20\n--------\nUnpredictably modifies an item",
      ),
    ).toMatchObject({ kind: "drop", key: "Vaal Orb" });
    expect(of(belt("Unique", "Headhunter\n"))).toMatchObject({
      kind: "unique",
      key: "Headhunter",
    });
    const rare = of(belt("Rare", "Doom Cord\n"));
    expect(rare).toMatchObject({ kind: "item", name: "shown name" });
    // the tag you put on it doesn't make it another item
    const tagged =
      belt("Rare", "Doom Cord\n") + "\n--------\nNote: ~b/o 5 exalted";
    expect(of(tagged).key).toBe(rare.key);
    expect(of(belt("Rare", "Gale Cord\n")).key).not.toBe(rare.key);
  });
  it("keeps one price for each thing and league, until it is cleared", () => {
    const t = { kind: "drop", key: "Vaal Orb", name: "Vaal Orb" } as const;
    const p = (amount: number, league = "A"): OwnPrice => ({
      ...t,
      amount,
      coin: "chaos",
      at: 1,
      league,
    });
    let list = setOwn(setOwn(setOwn([], p(1)), p(2, "B")), p(3));
    expect(list.map((o) => o.amount)).toEqual([3, 2]);
    expect(ownFor(list, t, "A")!.amount).toBe(3);
    list = clearOwn(list, t, "A");
    expect(ownFor(list, t, "A")).toBeUndefined();
    expect(ownFor(list, t, "B")!.amount).toBe(2);
  });
  it("puts yours in place of the market's, also for what nobody trades", () => {
    const rows = [row("Vaal Orb", 5), row("Chaos Orb", 12, 0.1)];
    const own = [
      { kind: "drop", key: "Vaal Orb", ex: 310 },
      { kind: "drop", key: "New Thing", ex: 40 },
      { kind: "white", key: "Heavy Belt", ex: 9 },
    ] as const;
    const drops = rankDrops(ownRows(rows, [...own], 300), 300, tiers);
    const at = Object.fromEntries(drops.map((d) => [d.name, d.tier]));
    expect(at["Vaal Orb"]).toBe(step(310));
    expect(at["New Thing"]).toBe(step(40));
    expect(drops).toHaveLength(3);
    expect(ownRows(rows, [], 300)).toBe(rows);
  });
  it("moves whites and uniques, and says which ones moved", () => {
    const u = (top: number, open = false) => ({
      base: "Heavy Belt",
      top,
      low: top,
      open,
    });
    expect(uniqueStep(u(320), loud, 10)).toBe(step(320));
    expect(uniqueStep(u(320, true), loud, 10)).toBe(step(320) + 1);
    expect(uniqueStep(u(3), loud, 10)).toBe(-1);
    const white = { base: "Heavy Belt", ex: 2 };
    expect(whiteStep(white, loud)).toBe(loud.length - 1);
    expect(whiteStep({ ...white, extra: true }, loud)).toBe(-1);
    const steps = (ex: number, top: number) =>
      stepsOf([], tiers, {
        minEx: 10,
        whites: [{ base: "Heavy Belt", ex }],
        uniques: [u(top)],
      });
    expect(movedSince(steps(12, 320), steps(13, 330), tiers)).toEqual([]);
    expect(movedSince(steps(12, 320), steps(400, 320), tiers)).toEqual([
      "white: Heavy Belt",
    ]);
    expect(movedSince(steps(12, 320), steps(12, 2), tiers)).toEqual([
      "unique: Heavy Belt",
    ]);
  });
  it("says on the sheet that it is yours", () => {
    const deal = { own: true, listed: true, count: 0 } as Parameters<
      typeof whyPrice
    >[0];
    expect(
      whyPrice(deal, { basis: [], total24: null, rows: [] }, String)[0],
    ).toMatch(/yourself/);
  });
});
