import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { ItemCategory, parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { both } from "@/web/gloam/gains";
import { setTiers } from "@/web/gloam/tiers";
import { rankVaal, vaalCan, vaalMods } from "@/web/gloam/vaal";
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
{ Implicit Modifier }
+25% to Lightning Resistance (implicit)
--------
{ Prefix Modifier "Hale" (Tier: 5) }
+60 to maximum Life`;

describe("a Vaal Orb on what you wear", () => {
  it("names the enchantments of that kind, defence by what the piece has", () => {
    const boots = vaalMods(ItemCategory.Boots, "Evasion Rating: 90");
    expect(boots[0]).toBe("(15-25)% increased Evasion Rating");
    expect(boots).toContain("(3-5)% increased Movement Speed");
    expect(
      vaalMods(
        ItemCategory.BodyArmour,
        "Evasion Rating: 90\nEnergy Shield: 30",
      )[0],
    ).toBe("(15-25)% increased Evasion and Energy Shield");
    expect(vaalMods(ItemCategory.Ring, "")).toHaveLength(12);
    expect(vaalMods(ItemCategory.Flask, "")).toEqual([]);
  });
  it("only promises a socket where there can be one", () => {
    const says = (c: ItemCategory, unique = false) =>
      vaalCan(c, unique).join(" ");
    expect(says(ItemCategory.Dagger)).toContain("rune socket");
    expect(says(ItemCategory.Ring)).not.toContain("rune socket");
    expect(says(ItemCategory.Wand)).toContain("quality");
    expect(says(ItemCategory.Ring, true)).toContain("0.78 and 1.22");
    expect(says(ItemCategory.Ring, true)).not.toContain("at random");
  });
  it("puts what your resistances lack first, without a build code", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 10, cold: 10, lightning: 10, chaos: 75 };
    const item = parseClipboard(RING)._unsafeUnwrap();
    const worn = wornFrom(item, "Left ring");
    cfg.worn = [worn];
    const rows = rankVaal(cfg, worn, RING);
    expect(rows).toHaveLength(12);
    expect(rows[0].gain && both(rows[0].gain)).toBeGreaterThan(0.01);
    const at = (re: RegExp) => rows.findIndex((r) => re.test(r.text));
    expect(at(/all Elemental/)).toBeLessThan(at(/Rarity/));
    expect(at(/all Elemental/)).toBeLessThan(at(/Chaos/));
  });
});
