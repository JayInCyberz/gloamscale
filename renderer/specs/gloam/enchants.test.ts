import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  defaultGloam,
  evaluateFit,
  scoreMods,
  withEnchants,
  wornFrom,
} from "@/web/gloam/build";
import { readListing } from "@/web/gloam/shop";
import { modRows, spots } from "@/web/gloam/sheet";
import { setTiers } from "@/web/gloam/tiers";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});

const ring = (enchant: string, corrupted = true) =>
  parseClipboard(`Item Class: Rings
Rarity: Rare
Grim Loop
Iron Ring
--------
Item Level: 75
${enchant ? `--------\n${enchant} (enchant)\n` : ""}--------
{ Prefix Modifier "Hale" (Tier: 5) }
+60 to maximum Life
${corrupted ? "--------\nCorrupted\n" : ""}`)._unsafeUnwrap();
const CHAOS = "+17% to Chaos Resistance";

describe("what a Vaal Orb put on a piece", () => {
  it("counts as its own, since it stays for good", () => {
    const texts = (e: string, c?: boolean) =>
      scoreMods(ring(e, c)).map((m) => m.text);
    expect(texts(CHAOS)).toHaveLength(2);
    expect(texts(CHAOS).join()).toContain("Chaos Resistance");
    expect(texts(CHAOS, false)).toHaveLength(1);
    expect(texts("")).toHaveLength(1);
  });
  it("makes the piece fit better", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 75, cold: 75, lightning: 75, chaos: 0 };
    const at = (e: string) => evaluateFit(ring(e), cfg).score;
    expect(at(CHAOS)).toBeGreaterThan(at(""));
  });
  it("shows among the mods, each with its own line", () => {
    const cfg = defaultGloam();
    const item = ring(CHAOS);
    const rows = modRows(item, cfg, evaluateFit(item, cfg));
    expect(rows.map((r) => r.side)).toContain("enchant");
    expect(rows.find((r) => r.side === "enchant")!.text).toContain("Chaos");
    expect(rows.find((r) => r.side === "prefix")!.text).toContain("Life");
  });
  it("is added to pieces saved without it, once", () => {
    const now = wornFrom(ring(CHAOS), "Left ring");
    const old = { ...now, mods: now.mods.filter((m) => !m.els.length) };
    const fixed = withEnchants([old]);
    expect(fixed[0].mods).toHaveLength(2);
    expect(withEnchants(fixed)).toBe(fixed);
  });
  it("is read off a listing", () => {
    const mod = (text: string) => [{ text, color: 0 }];
    const read = readListing({
      corrupted: true,
      itemLevel: "75",
      displayItem: {
        title: ["Grim Loop", "Iron Ring"],
        rarity: "Rare",
        enchantMods: mod(CHAOS),
        explicitMods: mod("+60 to maximum Life"),
      },
    } as never);
    expect(read!.lines[0]).toBe(CHAOS);
    expect(scoreMods(read!.item)).toHaveLength(2);
  });
  it("is never mixed up with a rune that gives the same", () => {
    const item = parseClipboard(`Item Class: Rings
Rarity: Rare
Grim Loop
Iron Ring
--------
Item Level: 75
--------
+12% to Fire Resistance (rune)
--------
{ Suffix Modifier "of the Volcano" (Tier: 2) }
+37% to Fire Resistance
--------
Sanctified`)._unsafeUnwrap();
    expect(scoreMods(item).map((m) => m.text)).toEqual([
      "+37% to Fire Resistance",
    ]);
    expect(spots(item)!.locked).toBe(true);
  });
});
