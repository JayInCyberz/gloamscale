import { describe, expect, it, vi } from "vitest";
import { buildWeights } from "@/web/gloam/build-weights";
import { defaultGloam } from "@/web/gloam/config";

const said = vi.hoisted(
  () => ({}) as Record<string, { damage: number; survival: number } | null>,
);
vi.mock("@/web/gloam/line-gains", () => ({
  linesGain: (_: unknown, [line]: string[]) => {
    const key = Object.keys(said).find((k) => line.includes(k));
    if (key && said[key] === null) return undefined;
    return key ? said[key] : { damage: 0, survival: 0 };
  },
}));
const set = (to: typeof said) => {
  for (const k of Object.keys(said)) delete said[k];
  Object.assign(said, to);
};

describe("priorities worked out on the build", () => {
  it("gives the most to what adds the most", () => {
    set({
      "Melee Skills": { damage: 0.3, survival: 0 },
      "Attack Speed": { damage: 0.1, survival: 0 },
      "maximum Life": { damage: 0, survival: 0.04 },
      "Armour": { damage: 0, survival: 0.005 },
    });
    const cfg = defaultGloam();
    const { weights, left } = buildWeights(cfg);
    expect(left).toBe(0);
    // one far ahead doesn't push the others down
    expect(weights).toMatchObject({
      meleeLevel: 5,
      attackSpeed: 5,
      life: 2,
      armourStat: 0,
      critChance: 0,
    });
    // these have no number, so they stay yours
    expect(weights.moveSpeed).toBe(cfg.weights.moveSpeed);
    expect(weights.physPct).toBe(cfg.weights.physPct);
  });
  it("keeps the rest apart when a weak weapon makes all flat damage huge", () => {
    set({
      "Cold Damage to Attacks": { damage: 1.6, survival: 0 },
      "Fire Damage to Attacks": { damage: 1.8, survival: 0 },
      "Melee Skills": { damage: 0.2, survival: 0 },
      "Attack Speed": { damage: 0.1, survival: 0 },
    });
    expect(buildWeights(defaultGloam()).weights).toMatchObject({
      flatCold: 5,
      flatFire: 5,
      meleeLevel: 5,
      attackSpeed: 3,
    });
  });
  it("never puts a resistance down, capped or not", () => {
    set({
      "Attack Speed": { damage: 0.1, survival: 0 },
      "Critical Hit": { damage: 0.1, survival: 0 },
      "Cold Resistance": { damage: 0, survival: 0.02 },
      "Chaos Resistance": { damage: 0, survival: 0.1 },
    });
    const cfg = defaultGloam();
    cfg.res = { ...cfg.res, cold: 75, fire: 75, chaos: 10 };
    const { weights } = buildWeights(cfg);
    // a piece without it would take you under the cap
    expect(weights.coldRes).toBe(cfg.weights.coldRes);
    expect(weights.fireRes).toBe(cfg.weights.fireRes);
    expect(weights.chaosRes).toBe(5);
  });
  it("changes nothing before all of it is known", () => {
    set({ "Attack Speed": null });
    const cfg = defaultGloam();
    const r = buildWeights(cfg);
    expect(r.left).toBe(1);
    expect(r.weights).toEqual(cfg.weights);
  });
});
