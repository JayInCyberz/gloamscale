import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { noVial, vialsFor, weakestSuffix } from "@/web/gloam/bloodmarks";
import { defaultGloam } from "@/web/gloam/build";
import { setCraftData, tagsOf } from "@/web/gloam/craft";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  setCraftData(
    JSON.parse(readFileSync("public/data/gloam/craft.json", "utf8")),
  );
});

const on = (base: string) => vialsFor(tagsOf(base)!);
const boots = (level = 80, extra = "") =>
  parseClipboard(
    `Item Class: Boots
Rarity: Rare
Grim Track
Rawhide Boots
--------
Item Level: ${level}
--------
{ Prefix Modifier "x" (Tier: 1) }
30(25-30)% increased Movement Speed
{ Suffix Modifier "x" (Tier: 1) }
+38(36-40)% to Cold Resistance
{ Suffix Modifier "x" (Tier: 1) }
+7(6-10) to Strength${extra}`,
  )._unsafeUnwrap();

describe("Bloodmarks", () => {
  it("knows what each vial can bring on a base", () => {
    const [eldra, ...rest] = on("Rawhide Boots");
    expect(rest).toEqual([]);
    expect(eldra.vial).toBe("Bloodvial of Eldra");
    expect(eldra.mods.flat().sort()).toEqual([
      "Cannot be Frozen",
      "Grants Skill: Decompose",
      "Immune to Chill",
    ]);
    // two vials work on an amulet, with lists of their own
    expect(on("Crimson Amulet").map((p) => [p.vial, p.mods.length])).toEqual([
      ["Bloodvial of Sevira", 5],
      ["Bloodvial of Rithva", 6],
    ]);
    expect(on("Topaz Ring").map((p) => p.vial)).toEqual([
      "Bloodvial of Rithva",
    ]);
    expect(on("Heavy Belt")[0].mods).toHaveLength(8);
    expect(on("Glass Shank")[0].mods).toHaveLength(4);
  });
  it("says when it can't be done", () => {
    expect(noVial(boots())).toBeNull();
    expect(noVial(boots(60))).toContain("item level 65");
    expect(noVial(boots(80, "\n--------\nCorrupted"))).toContain("changed");
  });
  it("gives up the suffix you would miss least", () => {
    const cfg = defaultGloam();
    const res = { fire: 20, cold: -26, lightning: 13, chaos: 0 };
    expect(weakestSuffix(boots(), cfg, res)!.text).toContain("Strength");
  });
});
