import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import {
  autoWeights,
  mayWorkOut,
  takeWorked,
} from "@/web/gloam/use-auto-weights";

const now = vi.hoisted(() => ({ lead: "Blade of Night", left: 0 }));
vi.mock("@/web/gloam/full-damage", () => ({
  engine: { error: "" },
  nameOf: (s: { name: string }) => s.name,
  skillsOf: () => ({ skills: [{ name: now.lead }] }),
  pickSkill: ([s]: unknown[]) => s,
}));
vi.mock("@/web/gloam/build-weights", () => ({
  buildWeights: () => ({ weights: { life: 5 }, gains: {}, left: now.left }),
}));

const read = () => {
  const cfg = defaultGloam();
  cfg.character = {
    importedAt: 1,
    code: "x",
    level: 74,
    className: "Shadow",
    ascendancy: "Assassin",
    stats: {},
    skills: [{ name: "Eclipse", supports: [] }],
  } as never;
  cfg.play = { ...cfg.play, auto: { ...cfg.weights } };
  return cfg;
};

describe("priorities that work themselves out", () => {
  beforeEach(() => Object.assign(now, { lead: "Blade of Night", left: 0 }));
  it("does it once for a character, and again after the next read", () => {
    const cfg = read();
    takeWorked(cfg, autoWeights(cfg)!);
    expect(cfg.weights).toEqual({ life: 5 });
    expect(mayWorkOut(cfg)).toBe(false);
    cfg.character!.importedAt = 2;
    expect(mayWorkOut(cfg)).toBe(true);
  });
  it("leaves yours alone", () => {
    const cfg = read();
    cfg.weights.life = 1;
    expect(mayWorkOut(cfg)).toBe(false);
  });
  it("waits for all of it, and for a skill that does the damage", () => {
    const cfg = read();
    now.left = 3;
    expect(autoWeights(cfg)).toBeUndefined();
    Object.assign(now, { lead: "Shade Dash", left: 0 });
    expect(autoWeights(cfg)).toBeUndefined();
  });
});
