import { expect, it, vi } from "vitest";
import type { GloamConfig } from "@/web/gloam/config";
import {
  broughtBy,
  ENEMY_IS,
  statesFor,
  turned,
  YOU_HAVE,
} from "@/web/gloam/fight-states";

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

it("says which gems or damage of yours bring it about", () => {
  const c = {
    character: {
      skills: [
        { name: "Assassin's Mark", supports: [] },
        { name: "Frost Wall", supports: ["Maim"] },
      ],
    },
  } as never;
  const data = {
    links: { "Frost Wall": [["Freeze"], []], "Ice Strike": [["Freeze"], []] },
    brings: { "Assassin's Mark": ["Critical Weakness"], "Maim": ["Maim"] },
  } as never;
  const skill = { types: { Cold: 60, Physical: 36, Fire: 4 } } as never;
  const by = (id: string) => broughtBy(id, c, data, skill);
  expect(by("conditionEnemyCriticalWeakness")).toEqual(["Assassin's Mark"]);
  expect(by("conditionEnemyFrozen")).toEqual([
    "your cold damage",
    "Frost Wall",
  ]);
  expect(by("conditionEnemyMaimed")).toEqual(["Maim"]);
  // four in a hundred is no fire build
  expect(by("conditionEnemyIgnited")).toEqual([]);
  expect(by("conditionLowLife")).toEqual([]);
});

it("can say no to what the loaded build has ticked", () => {
  const id = "conditionEnemyShocked";
  expect(turned([], id, false)).toEqual([id]);
  expect(turned([id], id, true)).toEqual([]);
  expect(turned([], id, true)).toEqual([`!${id}`]);
  expect(turned([`!${id}`], id, false)).toEqual([]);
});
