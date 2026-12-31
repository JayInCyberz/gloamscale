import { describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { needRes } from "@/web/gloam/style";
import { suggest } from "@/web/gloam/suggest";
import { whatIf } from "@/web/gloam/whatif";

const build = (Life: number) => {
  const cfg = defaultGloam();
  cfg.res = { cold: 75, chaos: 0, lightning: 75, fire: 75 };
  cfg.weights.chaosRes = 5;
  cfg.character = {
    importedAt: 0,
    ascendancy: "",
    skills: [],
    unread: [],
    className: "Sorceress",
    level: 90,
    stats: { Life, EnergyShield: 7000 },
  };
  cfg.worn = ["Helmet", "Belt", "Boots"].map((slot) => ({
    slot,
    name: "x",
    mods: [],
    rarity: "Rare",
  }));
  return cfg;
};
describe("with Chaos Inoculation", () => {
  it("chaos resistance is nothing to go and get", () => {
    expect(needRes(build(1)).chaos).toBeNull();
    expect(needRes(build(1)).cold).toBe(75);
    expect(needRes(build(1500)).chaos).toBe(0);
    const wants = (cfg: ReturnType<typeof build>) =>
      suggest(cfg).some((s) => (s.gains ?? []).some((g) => g.el === "chaos"));
    expect(wants(build(1500))).toBe(true);
    expect(wants(build(1))).toBe(false);
  });
  it("losing it is no warning", () => {
    const warns = (ci: boolean) =>
      whatIf(
        {
          res: { cold: 75, chaos: 0, lightning: 75, fire: 75 },
          worn: [
            {
              slot: "Belt",
              mods: [{ key: "chaosRes", els: ["chaos"], value: 20 }],
            },
          ],
          style: { ci },
        } as never,
        { Belt: null } as never,
        false,
      ).warnings;
    expect(warns(false).join()).toContain("Chaos resistance falls");
    expect(warns(true)).toEqual([]);
  });
});
