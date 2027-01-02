import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { nextSupport } from "@/web/gloam/support-next";

const engine = vi.hoisted(() => ({
  supports: [] as string[],
  best: [] as Array<{ name: string; more: number; lineage?: boolean }>,
}));
vi.mock("@/web/gloam/full-damage", async (real) => ({
  ...(await real<object>()),
  skillsOf: () => ({ skills: [{}] }),
  pickSkill: () => ({ gem: "Spark", group: 4, supports: engine.supports }),
  supportsFor: () => engine.best,
  supportsOf: () => engine.supports.map((name) => ({ name, more: 0 })),
  gemTried: (_: unknown, __: unknown, { on }: { on: string }) =>
    on === "Rapid Casting II" ? 0.04 : 0.1,
}));
const PRICES: Record<string, number> = {
  "Lesser Jeweller's Orb": 1,
  "Greater Jeweller's Orb": 5,
};
const priceOf = (name: string) =>
  PRICES[name] ?? (name.startsWith("Uncut Support Gem") ? 0.5 : null);
const you = (supports: string[], wants: string[] = []) => {
  engine.supports = supports;
  const cfg = defaultGloam();
  cfg.character = {
    skills: [{ name: "Spark", level: 9, quality: 0, supports, sets: [] }],
  } as never;
  if (wants.length)
    cfg.guide = {
      skillSets: [{ skills: [{ name: "Spark", supports: wants }] }],
      skillPick: 0,
    } as never;
  return cfg;
};
const TWO = ["Acrimony", "Rapid Casting I"];

describe("the next support for your main skill", () => {
  beforeEach(() => {
    engine.best = [
      { name: "Uruk's Smelting", more: 0.9, lineage: true },
      // these would change how the skill works
      { name: "Concentrated Area", more: 0.6 },
      { name: "Hourglass", more: 0.5 },
      { name: "Considered Casting", more: 0.3 },
      { name: "Rapid Casting II", more: 0.25 },
      { name: "Magnified Area I", more: 0.01 },
    ];
  });
  it("counts the orb for the socket, and a lineage support without a price", () => {
    const { best, left } = nextSupport(you(TWO), priceOf, 10);
    expect(left).toBe(0);
    expect(best).toMatchObject({
      name: "Considered Casting",
      orb: "Lesser Jeweller's Orb",
      ex: 1.5,
      group: 4,
      gain: { damage: 0.3 },
      guide: false,
    });
    // the first two sockets are there from the start
    const one = nextSupport(you(["Acrimony"]), priceOf, 10).best;
    expect(one).toMatchObject({ orb: undefined, ex: 0.5 });
  });
  it("offers a lineage support you can pay and don't use yet", () => {
    const dear = (name: string) =>
      name === "Uruk's Smelting" ? 8 : priceOf(name);
    const flow = { name: "Uruk's Smelting", buy: "Uruk's Smelting", ex: 9 };
    expect(nextSupport(you(TWO), dear, 10).best).toMatchObject(flow);
    expect(nextSupport(you(TWO), dear, 8).best?.name).toBe(
      "Considered Casting",
    );
    const cfg = you(TWO);
    cfg.character!.skills.push({
      ...cfg.character!.skills[0],
      name: "Arc",
      supports: ["Uruk's Smelting"],
    });
    expect(nextSupport(cfg, dear, 10).best?.name).toBe("Considered Casting");
  });
  it("puts a higher tier in the place of the one you have when the orb is too dear", () => {
    const { best } = nextSupport(you(TWO), priceOf, 0.9);
    expect(best).toMatchObject({ name: "Rapid Casting II", ex: 0.5 });
    expect(best!.off).toBe("Rapid Casting I");
  });
  it("makes room where five are on and no build is followed", () => {
    const five = [...TWO, "Crescendo I", "Armour Break I", "Rage II"];
    const { best } = nextSupport(you(five), priceOf, 10);
    expect(best).toMatchObject({ orb: undefined, other: true, off: "Rage II" });
    expect(nextSupport(you(five, five), priceOf, 10).best?.other).toBe(false);
  });
  it("keeps the last sockets for the build you follow", () => {
    const wants = [...TWO, "Magnified Area I", "Crescendo I", "Armour Break I"];
    const { best } = nextSupport(you(TWO, wants), priceOf, 10);
    expect(best?.name).not.toBe("Considered Casting");
  });
});
