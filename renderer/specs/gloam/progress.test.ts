import { describe, expect, it } from "vitest";
import { defaultGloam, GloamConfig } from "@/web/gloam/config";
import { keepReading, keepStart, sinceThen } from "@/web/gloam/progress";
import { addChar, switchTo } from "@/web/gloam/profiles";

const HOUR = 3600e3;
const day = (n: number) => Date.UTC(2026, 11, n, 20);
const at = (cfg: GloamConfig, lightning: number, level: number, life = 900) => {
  cfg.res = { fire: 38, cold: 41, chaos: 16, lightning };
  cfg.level = level;
  cfg.panelStats = { Life: life };
};

describe("how far you came", () => {
  it("compares with the evening before and leaves out what stayed", () => {
    const cfg = defaultGloam();
    at(cfg, 2, 84);
    keepReading(cfg, day(28));
    at(cfg, 20, 84);
    keepReading(cfg, day(30));
    expect(sinceThen(cfg.progress)).toEqual({
      at: day(28),
      steps: [{ what: "lightning", from: 2, to: 20, unit: "%" }],
    });
    // an hour later it still speaks of the day before
    at(cfg, 45, 85, 1000);
    keepReading(cfg, day(30) + HOUR);
    expect(sinceThen(cfg.progress)).toEqual({
      at: day(28),
      steps: [
        { what: "lightning", from: 2, to: 45, unit: "%" },
        { what: "level", from: 84, to: 85, unit: "" },
        { what: "life", from: 900, to: 1000, unit: "" },
      ],
    });
  });
  it("keeps nothing twice, and forgets a reading taken back", () => {
    const cfg = defaultGloam();
    at(cfg, 2, 84);
    keepReading(cfg, day(28));
    keepReading(cfg, day(29));
    expect(cfg.progress).toHaveLength(1);
    expect(sinceThen(cfg.progress)).toBeNull();
    at(cfg, 200, 84);
    keepReading(cfg, day(30));
    at(cfg, 2, 84);
    keepReading(cfg, day(30) + 1);
    expect(cfg.progress.map((r) => r.at)).toEqual([day(28)]);
  });
  it("starts from what was known before the app kept count", () => {
    const cfg = defaultGloam();
    keepStart(cfg);
    expect(cfg.progress).toEqual([]);
    at(cfg, 2, 84);
    cfg.sheet = {
      at: day(28),
      char: cfg.charId,
      changes: [],
      before: { res: cfg.res, level: 84 },
      unclear: [],
    };
    keepStart(cfg);
    expect(cfg.progress).toMatchObject([{ at: day(28), level: 84 }]);
  });
  it("is each character's own", () => {
    const cfg = defaultGloam();
    at(cfg, 2, 84);
    keepReading(cfg, day(28));
    const first = cfg.charId;
    addChar(cfg, { name: "Two", className: "Monk", level: 1 });
    expect(cfg.progress).toEqual([]);
    switchTo(cfg, first);
    expect(cfg.progress).toHaveLength(1);
  });
});
