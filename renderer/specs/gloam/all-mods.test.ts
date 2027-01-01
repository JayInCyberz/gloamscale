import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { placeLine, setTiers, topRoll } from "@/web/gloam/tiers";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(
    JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")) as never,
  );
});
describe("mods off an abyssal bone", () => {
  it("have a best roll like any other", () => {
    expect(topRoll("Rings", "+15% to Fire and Chaos Resistances")).toBe(17);
    expect(topRoll("Amulets", "+1 to Level of all Skills")).toBe(1);
  });
  it("don't take the place of the usual mod", () => {
    expect(placeLine("Rings", "+120 to maximum Life")).toMatchObject({
      kind: "p",
      tier: 1,
    });
  });
});
describe("lines that keep their plus sign", () => {
  it("are read", () => {
    const item = parseClipboard(`Item Class: Crossbows
Rarity: Rare
Dire Step
Makeshift Crossbow
--------
Physical Damage: 7-12
Critical Hit Chance: 5.00%
Attacks per Second: 1.60
--------
Item Level: 82
--------
{ Suffix Modifier "of Stockpiling" (Tier: 1) }
Grenade Skills have +1 Cooldown Use`)._unsafeUnwrap();
    expect(item.unknownModifiers).toEqual([]);
    expect(item.newMods[0].stats[0].stat.ref).toBe(
      "Grenade Skills have +# Cooldown Use",
    );
  });
});
