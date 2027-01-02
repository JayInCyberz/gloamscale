import { expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/build";
import {
  fuelsOf,
  fuelSteps,
  refill,
  sayRefill,
} from "@/web/gloam/eclipse-fuel";

const gem = (name: string, supports: string[] = [], quality = 0) =>
  ({ name, level: 15, quality, supports, sets: [1] }) as never;
const cfgOf = (...skills: never[]) => {
  const cfg = defaultGloam();
  cfg.readSkills = skills;
  return cfg;
};
const DARK = "Regenerate 3 Darkness per second";

it("is only for those who use Eclipse", () => {
  expect(fuelsOf(cfgOf(gem("Ice Nova")), [], [])).toBeNull();
});
it("counts what fills Glory by itself, and your stealth skills", () => {
  const cfg = cfgOf(
    gem("Eclipse"),
    gem("Grim Bargain"),
    gem("Shroud", ["Conceal"]),
    gem("Bloodstalker"),
  );
  const fuels = fuelsOf(cfg, [DARK], [])!;
  const now = refill(fuels);
  expect(now.alone).toBeCloseTo(100 / 6);
  expect(now.pressed).toBeCloseTo(90 / 6);
  const steps = fuelSteps(fuels);
  expect(steps.map((s) => s.id)).toEqual(
    expect.arrayContaining(["girdle", "renown", "conceal:Bloodstalker"]),
  );
  // 16 a second with the belt
  expect(steps[0].id).toBe("girdle");
  expect(steps[0].then.pressed).toBeCloseTo(90 / 16);
});
it("reads the rune, the belt and what keeps Glory from your gear", () => {
  const cfg = cfgOf(gem("Eclipse", [], 20), gem("Grim Bargain"));
  const worn = [
    {
      slot: "Gloves",
      name: "Dusk Grip",
      text: "50% increased Glory generation (rune)",
    },
    { slot: "Belt", name: "Meginord's Girdle", text: "" },
    {
      slot: "Set II main hand",
      name: "Star",
      text: "70(60-75)% chance for Skills to retain 40% of Glory on use",
    },
  ];
  const fuels = fuelsOf(cfg, [], worn)!;
  const ids = fuels.filter((f) => f.have).map((f) => f.id);
  expect(ids).toEqual(["bargain", "girdle", "renown", "alloy", "quality"]);
  // 70% and 25% of the time 40 stay, 13 a second and half as much again
  expect(refill(fuels).alone).toBeCloseTo((100 - 40 * 0.95) / 19.5);
});
it("has no seconds when nothing comes in by itself", () => {
  expect(refill(fuelsOf(cfgOf(gem("Eclipse")), [], [])!).alone).toBeNull();
});
it("says what another piece does to it, and nothing when it is the same", () => {
  const cfg = cfgOf(gem("Eclipse"), gem("Grim Bargain"));
  const now = fuelsOf(cfg, [], [])!;
  const belt = { slot: "Belt", name: "Meginord's Girdle", text: "" };
  expect(sayRefill(now, fuelsOf(cfg, [], [belt])!)).toMatch(
    /in about 8 seconds instead of 33/,
  );
  expect(sayRefill(now, now)).toBe("");
});
it("counts coins, and names the one that fills it", () => {
  const cfg = cfgOf(gem("Eclipse"), gem("Grim Bargain"));
  const who = (coins: string[][]) => {
    cfg.character = {
      ascendancy: "Assassin",
      stats: {},
      skills: cfg.readSkills,
      coins,
    } as never;
    return fuelsOf(cfg, [], [])!;
  };
  expect(fuelSteps(who([])).map((s) => s.id)).toContain("coin");
  const mine = who([
    ["Skills which require Glory generate 3 Glory every 2 seconds"],
    ["30(20-35)% increased Glory generation"],
  ]);
  expect(refill(mine).alone).toBeCloseTo(100 / (4.5 * 1.3));
});
