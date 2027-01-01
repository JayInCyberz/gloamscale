import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultGloam } from "@/web/gloam/build";
import { builtInBest, linesGuess, linesWorth } from "@/web/gloam/line-gains";
import type { GloamConfig } from "@/web/gloam/config";

vi.mock("@/web/Config", () => ({
  AppConfig: () => ({ gloam: cfg }),
  saveConfig: () => {},
}));
let cfg: GloamConfig;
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
