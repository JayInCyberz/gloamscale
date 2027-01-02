import { describe, expect, it, vi } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { PRISM, rankQuality } from "@/web/gloam/gem-quality";
import { AT_20 } from "@/web/gloam/quality-data";

vi.mock("@/web/gloam/full-damage", () => ({
  skillsOf: () => ({ skills: [{ group: 1 }], stats: { spiritLeft: -58 } }),
  pickSkill: () => ({ group: 1, main: true }),
  skillOf: (_: unknown, name: string) =>
    ({
      "Spark": { group: 1 },
      "Blade of Night": { group: 2 },
      "Ghost Dance": { group: 3 },
    })[name] ?? null,
  vitalsOf: () => ({ spiritLeft: -47.5 }),
  qualityAdds: (
    _: unknown,
    skill: { group: number; main?: boolean },
    swap: { on: string; quality: number },
  ) => {
    expect(swap.quality).toBe(20);
    if (swap.on === "Spark") return skill.main ? 0.05 : undefined;
    return skill.group === 2 ? 0.2 : null;
  },
}));
const skill = (name: string, level: number, quality: number) => ({
  ...{ name, level, quality, supports: [], sets: [] },
});
const you = () => {
  const cfg = defaultGloam();
  cfg.character = {
    skills: [
      skill("Blade of Night", 0, 0),
      skill("Spark", 15, 12),
      skill("Arc", 15, 20),
      skill("Ghost Dance", 9, 0),
    ],
  } as never;
  cfg.guide = {
    skillSets: [{ skills: [skill("Ghost Dance", 18, 23)] }],
  } as never;
  return cfg;
};

describe("quality on skill gems", () => {
  it("counts the prisms each still needs, the most damage first", () => {
    const { rows, left } = rankQuality(you(), (n) => (n === PRISM ? 4 : null));
    expect(rows.map((r) => [r.name, r.has, r.prisms, r.ex])).toEqual([
      ["Spark", 12, 2, 8],
      // it gives Spirit back
      ["Ghost Dance", 0, 4, 16],
      // never read in, so it counts as having none
      ["Blade of Night", null, 4, 16],
    ]);
    expect(rows.map((r) => r.guide)).toEqual([false, true, false]);
    expect(rows.map((r) => r.spirit)).toEqual([null, 10, null]);
    expect(left).toBe(1);
  });
  it("says it in the game's words, whole numbers and seconds alike", () => {
    expect(AT_20["Blade of Night"]).toEqual([
      "Gains 20% of damage as Chaos damage",
    ]);
    expect(AT_20["Herald of Ice"]).toEqual(["+0.4 metres to Explosion radius"]);
    expect(Object.values(AT_20).flat().join()).not.toMatch(/[{}[\]]/);
  });
});
