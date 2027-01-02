import { expect, it, vi } from "vitest";
import type { GloamConfig } from "@/web/gloam/config";
import { bringsAbout } from "@/web/gloam/brought-lines";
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
  // one that only makes a freeze last longer
  const longer = {
    links: { "Deep Freeze": [["Freeze"], []] },
    supports: {
      "Deep Freeze": [
        "Supports any Skill that Hits, causing Freeze it inflicts to last longer.",
        [],
      ],
    },
  } as never;
  const deep = {
    character: { skills: [{ name: "Frostbolt", supports: ["Deep Freeze"] }] },
  } as never;
  expect(broughtBy("conditionEnemyFrozen", deep, longer, null)).toEqual([]);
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

it("names the passives and pieces whose lines bring it about", () => {
  const yes: Array<[string, string]> = [
    [
      "Intimidate",
      "Enemies are Intimidated for 4 seconds when you Immobilise them",
    ],
    ["Maim", "Attacks have 25% chance to Maim on Hit"],
    ["Broken Armour", "Breaks 120 Armour on Hit"],
    ["Broken Armour", "Ambushing Hits with this weapon Break 450 Armour"],
    ["Power Charge", "20% chance to gain a Power Charge on Hit"],
    ["Onslaught", "You gain Onslaught for 4 seconds on Kill"],
    ["Critical Weakness", "Parrying applies 10 Stacks of Critical Weakness"],
    ["Bleeding", "25% chance to inflict Bleeding on Hit"],
  ];
  for (const [word, line] of yes)
    expect([line, bringsAbout(word, line)]).toEqual([line, true]);
  const no: Array<[string, string]> = [
    ["Maim", "Immune to Maim"],
    ["Poison", "Immune to Poison"],
    ["Shock", "15% increased chance to Shock"],
    ["Broken Armour", "You can Break Enemy Armour to below 0"],
    ["Broken Armour", "Armour Break and Armour"],
    ["Onslaught", "Companions have 50% chance to gain Onslaught on Kill"],
    [
      "Power Charge",
      "10% chance when you gain a Power Charge to gain an additional Power Charge",
    ],
    ["Bleeding", "Deflected Hits cannot inflict Bleeding on you"],
    ["Endurance Charge", "Gain Endurance Charges instead of Power Charges"],
  ];
  for (const [word, line] of no)
    expect([line, bringsAbout(word, line)]).toEqual([line, false]);
  const own = [
    { name: "Paralysed in Fear", lines: [yes[0][1]] },
    { name: "your gloves", lines: ["+20 to Dexterity"] },
  ];
  const c = { character: { skills: [] } } as never;
  expect(
    broughtBy(
      "conditionEnemyIntimidated",
      c,
      { links: {} } as never,
      null,
      own,
    ),
  ).toEqual(["Paralysed in Fear"]);
});
