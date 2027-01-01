import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { withHeadings } from "@/web/gloam/pob";
import { defaultGloam, evaluateFit, wornFrom } from "@/web/gloam/build";
import { builtInBest, linesGuess, linesWorth } from "@/web/gloam/line-gains";
import type { GloamConfig } from "@/web/gloam/config";

vi.mock("@/web/Config", () => ({
  AppConfig: () => ({ gloam: cfg }),
  saveConfig: () => {},
}));
let cfg: GloamConfig;
beforeAll(async () => {
  setupTests();
  await init("en");
});
beforeEach(() => {
  cfg = defaultGloam();
  cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
});

describe("lines without a build code", () => {
  it("counts resistances off the panel", () => {
    const g = linesGuess(cfg, ["+(20-30)% to Lightning Resistance"])!;
    expect(g.damage).toBeNull();
    expect(g.survival).toBeGreaterThan(0.04);
  });
  it("says what has no number at once, instead of waiting for it", () => {
    expect(linesWorth(cfg, ["(7-9)% increased Attack Speed"])).toBeNull();
  });
  it("counts attack speed off the dagger you read in", () => {
    const dagger = parseClipboard(`Item Class: Daggers
Rarity: Rare
Foe Bite
Glass Shank
--------
Physical Damage: 20-40
Critical Hit Chance: 12.00%
Attacks per Second: 1.60
--------
Item Level: 70
--------
+20 to Dexterity`)._unsafeUnwrap();
    cfg.worn = [wornFrom(dagger, "Set I main hand")];
    const g = linesWorth(cfg, ["(7-9)% increased Attack Speed"])!;
    expect(g.damage).toBeCloseTo(0.08, 2);
    const ice = "Gain (15-20)% of Damage as Extra Cold Damage";
    expect(linesWorth(cfg, [ice])!.damage).toBeCloseTo(0.18, 2);
    expect(linesWorth(cfg, ["Grants Skill: Unleash"])).toBeNull();
  });
  it("counts levels of all attack skills like those of melee skills", () => {
    const amulet = (line: string) => {
      const item = parseClipboard(
        withHeadings(
          `Item Class: Amulets\nRarity: Rare\nSol Charm\nCrimson Amulet\n--------\nItem Level: 80\n--------\n${line}`,
        ),
      )._unsafeUnwrap();
      return evaluateFit(item, cfg).score;
    };
    const melee = amulet("+2 to Level of all Melee Skills");
    expect(melee).toBeGreaterThan(0);
    expect(amulet("+2 to Level of all Attack Skills")).toBe(melee);
    expect(amulet("+2 to Level of all Skills")).toBe(melee);
    expect(amulet("+2 to Level of all Fire Spell Skills")).toBeLessThan(melee);
  });
  it("counts nothing over the cap", () => {
    cfg.res.lightning = 75;
    expect(linesGuess(cfg, ["+25% to Lightning Resistance"])).toBeNull();
  });
  it("takes the pair of a Two-Stone Ring that you lack", () => {
    const pair = (fire: number, cold: number, lightning: number) => {
      cfg.res = { fire, cold, lightning, chaos: 16 };
      return builtInBest(cfg, ["+(12-16)% to Fire and Cold Resistances"])
        .lines[0];
    };
    expect(pair(75, 40, 2)).toBe("+(12-16)% to Cold and Lightning Resistances");
    expect(pair(30, 75, 2)).toBe("+(12-16)% to Fire and Lightning Resistances");
    expect(pair(30, 40, 75)).toBe("+(12-16)% to Fire and Cold Resistances");
  });
});
