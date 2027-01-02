import { expect, it, vi } from "vitest";
import type { GloamConfig } from "@/web/gloam/config";
import { ENEMY_IS, statesFor, YOU_HAVE } from "@/web/gloam/fight-states";

const adds = vi.hoisted(() => vi.fn());
vi.mock("@/web/gloam/full-damage", () => ({
  stateAdds: adds,
  skillsOf: () => ({ skills: [{ name: "Spark" }] }),
  pickSkill: (l: unknown[]) => l[0],
}));
const cfg = (...states: string[]) => ({ play: { states } }) as GloamConfig;

it("lists what would change something, the most first, and keeps the ticks", () => {
  // the ticked one is tried by taking it off: a fifth less
  adds.mockImplementation((_c, _s, id, kind) =>
    kind === "statesGuard"
      ? 0
      : id === "conditionEnemyShocked"
        ? -0.2
        : id === "conditionEnemyFrozen"
          ? 0.5
          : 0,
  );
  const rows = statesFor(
    cfg("conditionEnemyShocked", "conditionEnemyMoving"),
    ENEMY_IS,
  )!;
  expect(rows.map((r) => [r.says, r.on])).toEqual([
    ["Frozen", false],
    ["Shocked", true],
    ["moving", true],
  ]);
  expect(rows[1].gain.damage).toBeCloseTo(0.25);
  expect(statesFor(cfg(), YOU_HAVE)).toEqual([]);
});

it("waits until all of them were tried", () => {
  adds.mockReturnValue(undefined);
  expect(statesFor(cfg(), YOU_HAVE)).toBeUndefined();
});
