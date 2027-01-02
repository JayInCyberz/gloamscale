import { describe, expect, it } from "vitest";
import { BOSSES } from "@/web/gloam/bosses";
import { CAMPAIGN } from "@/web/gloam/campaign";
import {
  CHALLENGES,
  cheapestUse,
  countOf,
  type Known,
  sayChallenges,
} from "@/web/gloam/challenges";
import { PATHS } from "@/web/gloam/endgame";

const none: Known = { steps: [], bonuses: [], level: 85 };
const named = (id: string) => CHALLENGES.find((c) => c.id === id)!;

describe("league challenges", () => {
  it("only names parts the app has", () => {
    const steps = PATHS.flatMap((p) => p.steps.map((s) => s.id));
    const bonuses = CAMPAIGN.map((c) => c.id);
    for (const c of CHALLENGES) {
      expect(c.parts.length >= c.need || c.level).toBeTruthy();
      for (const p of c.parts) {
        if (p.id && !p.id.startsWith("ch-")) expect(steps).toContain(p.id);
        for (const b of p.bonus ?? []) expect(bonuses).toContain(b);
        if (p.boss) expect(BOSSES.map((b) => b.id)).toContain(p.boss);
      }
    }
  });
  it("counts the level, the campaign bonuses and the steps of the paths", () => {
    expect(countOf(named("master"), { ...none, level: 90 })).toBe(1);
    expect(
      countOf(named("collector"), { ...none, bonuses: ["beira", "tasalio"] }),
    ).toBe(1);
    const k = {
      ...none,
      steps: ["exp-ocean", "breach-hive", "del-sim", "rit-rite"],
    };
    expect(countOf(named("wayfarer"), k)).toBe(3);
    expect(sayChallenges(k)).toBe(
      "1 of 8 done. One more brings the Lordsworn Boots.",
    );
    expect(sayChallenges({ ...k, level: 91 })).toBe(
      "2 of 8 done. Two more bring the Lordsworn Gloves.",
    );
  });
  it("adds up the cheapest materials still to use", () => {
    const parts = named("forgemaster").parts;
    const price = (n: string) => parts.findIndex((p) => p.text === n) + 1;
    expect(cheapestUse(none, price)).toMatchObject({ ex: 78 });
    const k = { ...none, steps: parts.slice(0, 10).map((p) => p.id!) };
    expect(cheapestUse(k, price)).toEqual({
      names: ["Auric Gold", "Eternal Gold"],
      ex: 23,
    });
    expect(cheapestUse(none, () => null)).toBeNull();
  });
});
