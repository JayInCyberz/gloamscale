import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { clash } from "@/web/gloam/families";
import { boneMods, setCraftData } from "@/web/gloam/craft";
import { bestFor, groupOf, keptOff } from "@/web/gloam/aim";

beforeAll(async () => {
  setupTests();
  await init("en");
  setCraftData(
    JSON.parse(readFileSync("public/data/gloam/craft.json", "utf8")),
  );
});

describe("which mods keep each other off", () => {
  it("goes by the families of the game, whatever side they are on", () => {
    expect(clash("IncreasedLife", "IncreasedLife")).toBe(true);
    expect(clash("ReducedChillDuration", "ReducedShockDuration")).toBe(true);
    expect(
      clash(
        "GlobalIncreaseColdSpellSkillGemLevelWeapon",
        "GlobalIncreaseSpellSkillGemLevelWeapon",
      ),
    ).toBe(true);
    expect(clash("FireResistance", "ColdResistance")).toBe(false);
    expect(
      clash(
        "EssenceAttackSkillLevel",
        "GlobalIncreaseMeleeSkillGemLevelWeapon",
      ),
    ).toBe(true);
  });
  it("never picks two of a family as the best mods", () => {
    const weights = {
      meleeLevel: 9,
      projLevel: 9,
      minionLevel: 9,
      skillLevel: 9,
      life: 1,
    } as never;
    for (const [base, kind] of [
      ["Gold Amulet", "Amulets"],
      ["Crescent Dagger", "Daggers"],
    ]) {
      const got = bestFor(base, kind, 82, { weights, useCaps: true }, {});
      for (const a of got)
        for (const b of got)
          if (a !== b) expect(clash(groupOf(a), groupOf(b))).toBe(false);
    }
  });
  it("knows the family of a mod that only a bone brings", () => {
    const all = boneMods("Crescent Dagger", 100);
    expect(all.length).toBeGreaterThan(3);
    expect(all.every((m) => m.group)).toBe(true);
  });
  it("says which line of a piece keeps another mod off", () => {
    const by = keptOff(
      "Crescent Dagger",
      "Daggers",
      [
        '{ Suffix Modifier "of Combat" (Tier: 2) — Attack }',
        "+3(3-4) to Level of all Melee Skills",
        '{ Prefix Modifier "Frozen" (Tier: 3) — Cold }',
        "Adds 30(28-35) to 50(45-55) Cold Damage",
      ].join("\n"),
    );
    // Perfect Essence of Battle
    expect(by("EssenceAttackSkillLevel")).toBe(
      "+3 to Level of all Melee Skills",
    );
    expect(by("LocalCriticalStrikeMultiplier")).toBeUndefined();
  });
});
