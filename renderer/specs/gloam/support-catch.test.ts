import { beforeEach, describe, expect, it } from "vitest";
import { defaultGloam, type GloamConfig } from "@/web/gloam/config";
import { catchOf, keeps, noCatch, vouched } from "@/web/gloam/support-catch";
import { toSwap } from "@/web/gloam/full-damage";

const COLD = { Cold: 900, Fire: 50, Lightning: 50 };
const BLADE = "Blade of Night";
let cfg: GloamConfig;
const skill = (name: string, supports: string[] = []) => ({
  ...{ name, level: 15, quality: 0, supports, sets: [] },
});
beforeEach(() => {
  cfg = defaultGloam();
  cfg.character = {
    class: "Shadow",
    skills: [
      skill(BLADE, ["Embitter", "Execute III"]),
      skill("Eclipse"),
      skill("Herald of Ice"),
    ],
  } as never;
});

describe("what a support changes beside the damage", () => {
  it("says what the skill waits for", () => {
    const first = (name: string) => catchOf(cfg, name, COLD)[0];
    expect(first("Zerphi's Infamy")).toMatch(/50 Glory/);
    expect(first("Garukhan's Resolve")).toMatch(/12 Combo/);
    expect(first("Hit and Run")).toMatch(/moving 10 metres/);
    expect(first("Dauntless")).toMatch(/1\.5 seconds/);
    expect(first("Excise")).toMatch(/every 8 seconds/);
    expect(first("Breachlord's Amalgam")).toMatch(/cooldown/);
    expect(first("Inexorable Critical")).toMatch(/too high/);
    expect(first("Concentrated Area")).toMatch(/50%/);
    for (const name of ["Elemental Armament II", "Close Combat II", "No such"])
      expect(catchOf(cfg, name, COLD)).toEqual([]);
  });
  it("says who counts on what its hits can't do any more", () => {
    expect(catchOf(cfg, "Elemental Focus", COLD)).toEqual([
      "Its hits can't freeze, shock or ignite any more, which your Herald of Ice counts on.",
    ]);
    // it never froze anything, and nothing of yours wants bleeding
    expect(catchOf(cfg, "Elemental Focus", { Physical: 100 })).toEqual([]);
    expect(catchOf(cfg, "Bloodlust", COLD)).toEqual([]);
  });
  it("leaves alone what the guide has on that very skill", () => {
    expect(noCatch(cfg, "Shadow Assault", "Concentrated Area")).toBe(true);
    expect(noCatch(cfg, BLADE, "Concentrated Area")).toBe(false);
    cfg.guide = {
      skillSets: [{ skills: [{ name: BLADE, supports: ["Hit and Run"] }] }],
      skillPick: 0,
    } as never;
    expect(vouched(cfg, BLADE, "Hit and Run")).toBe(true);
    expect(noCatch(cfg, BLADE, "Zerphi's Infamy")).toBe(false);
  });
});

describe("a support that is worth more than its number", () => {
  it("is never the one to give up", () => {
    expect(keeps(cfg, BLADE, "Embitter", 0.08)).toBe(
      "Helps it freeze, which your Herald of Ice counts on",
    );
    expect(keeps(cfg, BLADE, "Biting Frost I")).toMatch(/frozen/);
    expect(keeps(cfg, BLADE, "Execute III", 0.08)).toBe("");
    const own = [
      { name: "Close Combat II", more: 0.18 },
      { name: "Execute III", more: 0.085 },
      { name: "Embitter", more: 0.077 },
    ];
    expect(toSwap(cfg, { gem: BLADE } as never, own)?.name).toBe("Execute III");
    cfg.character!.skills.pop();
    expect(toSwap(cfg, { gem: BLADE } as never, own)?.name).toBe("Embitter");
  });
});
