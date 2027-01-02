import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { ItemCategory, parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { both } from "@/web/gloam/gains";
import {
  raisedFrom,
  raisesIn,
  sacrificeFor,
  trySacrifice,
} from "@/web/gloam/sacrifice";
import { rankSure } from "@/web/gloam/sure";
import { setTiers } from "@/web/gloam/tiers";
import { vaalMods } from "@/web/gloam/vaal";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});

const RING = `Item Class: Rings
Rarity: Rare
Grim Loop
Topaz Ring
--------
Item Level: 75
--------
+8(5-10)% to all Elemental Resistances (enchant)
--------
{ Implicit Modifier }
+25% to Lightning Resistance (implicit)
--------
{ Prefix Modifier "Hale" (Tier: 5) }
+60 to maximum Life
{ Suffix Modifier "of the Drake" (Tier: 4) }
+30% to Fire Resistance
--------
Corrupted`;

describe("Orbs of Sacrifice on a corrupted piece", () => {
  it("knows which one works on what", () => {
    expect(sacrificeFor(ItemCategory.Ring)).toContain("Kamasa");
    expect(sacrificeFor(ItemCategory.Gloves)).toContain("Kopec");
    expect(sacrificeFor(ItemCategory.Focus)).toContain("Kopec");
    expect(sacrificeFor(ItemCategory.Dagger)).toContain("Yaomac");
    expect(sacrificeFor(ItemCategory.Quiver)).toContain("Yaomac");
  });
  it("raises what a Vaal Orb puts there", () => {
    expect(raisedFrom("Damage Penetrates (10-15)% Cold Resistance")).toBe(
      "Damage Penetrates (25-40)% Cold Resistance",
    );
    // one and two-handed weapons differ
    expect(raisedFrom("Adds 9 to 14 Cold Damage")).toContain("(28-42)");
    expect(raisedFrom("Adds 14 to 20 Cold Damage")).toContain("(51-57)");
    const all = [
      ItemCategory.Gloves,
      ItemCategory.Dagger,
      ItemCategory.Ring,
      ItemCategory.Helmet,
    ].flatMap((c) => vaalMods(c, "Evasion Rating: 90"));
    expect(all.filter((m) => !raisedFrom(m))).toEqual([]);
  });
  it("reads the enchantment off the piece, once", () => {
    expect(raisesIn(RING).map((r) => [r.line, r.to])).toEqual([
      [
        "+8% to all Elemental Resistances",
        "+(15-35)% to all Elemental Resistances",
      ],
    ]);
    // raised already
    expect(raisesIn(RING.replace("+8(5-10)%", "+25(15-35)%"))).toEqual([]);
  });
  it("counts the mod that goes", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 10, cold: 10, lightning: 10, chaos: 75 };
    const worn = wornFrom(parseClipboard(RING)._unsafeUnwrap(), "Left ring");
    cfg.worn = [worn];
    const { rows, left } = trySacrifice(cfg, worn, RING);
    expect(left).toBe(0);
    expect(rows).toHaveLength(1);
    const [r] = rows;
    expect(r.of).toBe(2);
    expect(both(r.alone)).toBeGreaterThan(0);
    expect(both(r.gain)).toBeLessThan(both(r.alone));
    expect(r.worst.mod).toContain("Fire Resistance");

    const orb = "Kamasa's Orb of Sacrifice";
    const offers = (budget: number) =>
      rankSure(
        cfg,
        { "Left ring": RING },
        (n) => (n === orb ? 20 : null),
        budget,
      ).rows.map((x) => x.name);
    // it costs more than it brings here, until the piece has less to lose
    expect(offers(50)).toEqual(both(r.gain) > 0.01 ? [orb] : []);
    expect(offers(10)).toEqual([]);
  });
});
