import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { init } from "@/assets/data";
import { setupTests } from "../vitest.setup";
import { wornFrom } from "@/web/gloam/build";
import {
  defaultGloam,
  GloamConfig,
  GuideBuild,
  GuidePiece,
  SkillInfo,
  WornItem,
} from "@/web/gloam/config";
import { byGain, compareBuild, gemTier, pieceOf } from "@/web/gloam/guide";
import { setPieceData } from "@/web/gloam/pieces";
import { PobError, readBuild, readCharacter } from "@/web/gloam/pob";

const skill = (
  name: string,
  supports: string[] = [],
  level = 10,
): SkillInfo => ({
  name,
  level,
  quality: 0,
  supports,
  sets: [1, 2, 3],
});
const piece = (slot: string, more: Partial<GuidePiece> = {}): GuidePiece => ({
  slot,
  name: "X",
  base: "Steel Ring",
  rarity: "Rare",
  category: slot.includes("ring") ? "Ring" : slot,
  mods: [],
  ...more,
});
const worn = (slot: string, more: Partial<WornItem> = {}): WornItem => ({
  slot,
  name: `My ${slot}`,
  mods: [],
  rarity: "Rare",
  category: slot.includes("ring") ? "Ring" : slot,
  ...more,
});
const mod = (key: string) => ({
  text: "",
  key,
  els: [],
  value: 1,
  quality: 1,
  demand: 0,
});
function cfg(
  goal: { skills?: SkillInfo[]; main?: string[]; gear?: GuidePiece[] },
  mine: { skills?: SkillInfo[]; worn?: WornItem[]; level?: number },
  more: Partial<GloamConfig> = {},
): GloamConfig {
  const guide: GuideBuild = {
    name: "SiahZ",
    importedAt: 0,
    className: "Shadow",
    ascendancy: "Assassin",
    skillSets: goal.skills
      ? [{ title: "a", skills: goal.skills, main: goal.main ?? [] }]
      : [],
    skillPick: 0,
    gearSets: goal.gear ? [{ title: "a", gear: goal.gear, unread: [] }] : [],
    gearPick: 0,
    done: [],
  };
  return {
    ...defaultGloam(),
    guide,
    worn: mine.worn ?? [],
    character: mine.skills
      ? {
          importedAt: 0,
          level: mine.level ?? 90,
          className: "Shadow",
          ascendancy: "",
          stats: {},
          skills: mine.skills,
          unread: [],
        }
      : null,
    ...more,
  };
}

describe("build checklist, skills", () => {
  it("knows a support's tiers", () => {
    expect(gemTier("Rapid Attacks II")).toEqual({
      family: "Rapid Attacks",
      tier: 2,
    });
    expect(gemTier("Eclipse")).toEqual({ family: "Eclipse", tier: 0 });
  });
  it("puts the main skill first and names what is missing", () => {
    const r = compareBuild(
      cfg(
        {
          skills: [
            skill("Eclipse", ["Persistence"]),
            skill("Shadow Strike", ["Rapid Attacks II", "Brutality I"], 19),
            skill("Whirling Blades"),
          ],
          main: ["Shadow Strike"],
        },
        {
          skills: [
            skill("Shadow Strike", ["Rapid Attacks I", "Longshot"], 12),
            skill("Whirling Blades", ["Extra"]),
            skill("Leap"),
          ],
        },
      ),
    )!;
    expect(r.todo.map((c) => c.todo)).toEqual([
      "Shadow Strike: add Brutality I; raise to Rapid Attacks II; level 12 to 19",
      "Get Eclipse",
    ]);
    expect(r.todo[0].why).toBe("The build doesn't use your Longshot here.");
    expect(r.same.map((c) => c.name)).toEqual(["Whirling Blades"]);
    expect(r.extra).toEqual(["Leap"]);
  });
  it("doesn't ask for a gem level your level can't use", () => {
    const at = (level: number) =>
      compareBuild(
        cfg(
          { skills: [skill("A", [], 20)] },
          { skills: [skill("A", [], 9)], level },
        ),
      )!.todo.length;
    expect(at(36)).toBe(0);
    expect(at(90)).toBe(1);
  });
  it("keeps a tick, and lists nothing without a character", () => {
    const c = cfg({ skills: [skill("A")] }, { skills: [skill("B")] });
    c.guide!.done = ["Get A"];
    expect(compareBuild(c)).toMatchObject({
      todo: [],
      ticked: [{ todo: "Get A" }],
    });
    expect(compareBuild(cfg({ skills: [skill("A")] }, {}))!.todo).toEqual([]);
    expect(compareBuild(defaultGloam())).toBeNull();
  });
});

describe("build checklist, gear", () => {
  it("finds a unique in either ring slot, and compares the other", () => {
    const r = compareBuild(
      cfg(
        {
          gear: [
            piece("Left ring", { rarity: "Unique", name: "Dream Fragments" }),
            piece("Right ring", { mods: [{ key: "life", value: 80 }] }),
          ],
        },
        {
          worn: [
            worn("Left ring", { name: "Junk" }),
            worn("Right ring", { rarity: "Unique", name: "Dream Fragments" }),
          ],
        },
      ),
    )!;
    expect(r.same.map((c) => c.name)).toEqual(["Left ring"]);
    expect(r.todo).toMatchObject(
      [{ todo: "Your right ring lacks life", why: /Junk/ }].map((x) => ({
        todo: x.todo,
      })),
    );
    expect(r.todo[0].why).toContain("Junk");
  });
  it("skips resistances you have enough of, and stats you weigh at nothing", () => {
    const gear = [
      piece("Gloves", {
        mods: ["coldRes", "fireRes", "rarity", "attackSpeed"].map((key) => ({
          key,
          value: 1,
        })),
      }),
    ];
    const r = compareBuild(
      cfg(
        { gear },
        { worn: [worn("Gloves", { mods: [mod("life")] })] },
        { res: { cold: 2, chaos: -15, lightning: 75, fire: 75 } },
      ),
    )!;
    expect(r.todo[0].todo).toBe("Your gloves lack cold res, attack speed");
  });
  it("says when a slot is empty, a unique missing or the kind is wrong", () => {
    const r = compareBuild(
      cfg(
        {
          gear: [
            piece("Belt"),
            piece("Helmet", { rarity: "Unique", name: "Crown" }),
            piece("Set I main hand", { category: "Dagger", base: "Kris" }),
          ],
        },
        {
          skills: [],
          worn: [worn("Helmet"), worn("Set I main hand", { category: "Claw" })],
        },
      ),
    )!;
    expect(r.todo.map((c) => c.todo)).toEqual([
      "Fill your belt",
      "Change your Set I main hand to a Kris",
      "Get Crown for your helmet",
    ]);
    expect(r.todo[2].buy).toEqual({ name: "Crown" });
  });
});

describe("build checklist, reading a code", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const file = (n: string) => readFileSync(join(__dirname, n), "utf8");

  it("matches a character against its own code", async () => {
    const code = file("pob-import.txt");
    const [me, build] = [await readCharacter(code), await readBuild(code)];
    const c = {
      ...defaultGloam(),
      worn: me.gear.map((g) => wornFrom(g.item, g.slot, g)),
      character: me.info,
      guide: {
        ...build,
        name: "",
        importedAt: 0,
        done: [],
        gearSets: build.gearSets.map((s) => ({
          ...s,
          gear: s.gear.map((g) => pieceOf(wornFrom(g.item, g.slot, g))),
        })),
      },
    };
    const r = compareBuild(c)!;
    expect(r.todo).toEqual([]);
    expect(r.extra).toEqual([]);
    expect(r.same.length).toBeGreaterThan(10);
    expect(build.skillSets[0].main.length).toBeGreaterThan(0);
  });
  it("reads every stage and starts at the one in use", async () => {
    const group = (name: string) =>
      `<Skill enabled="true"><Gem enabled="true" gemId="Metadata/Items/Gems/SkillGemX" level="5" nameSpec="${name}"/></Skill>`;
    const b = await readBuild(
      `<PathOfBuilding2><Build className="Shadow" mainSocketGroup="2"/><Skills activeSkillSet="7"><SkillSet id="3" title="^7Early">${group("A")}</SkillSet><SkillSet id="5"/><SkillSet id="7" title="Late">${group("B")}${group("C")}</SkillSet></Skills></PathOfBuilding2>`,
    );
    expect(b.skillSets.map((s) => s.title)).toEqual(["Early", "Late"]);
    expect(b.skillPick).toBe(1);
    expect(b.skillSets.map((s) => s.main)).toEqual([[], ["C"]]);
    expect(b.gearSets).toEqual([]);
  });
  it("refuses something that is no code", async () => {
    await expect(readBuild("hello")).rejects.toBeInstanceOf(PobError);
  });
});

describe("build checklist, the main skill", () => {
  it("doesn't take the first group's word for it", () => {
    const r = compareBuild(
      cfg(
        {
          skills: [
            skill("Bloodstalker", ["Conceal"]),
            skill("Blade of Night", ["Execute III", "Embitter"], 19),
          ],
          main: ["Bloodstalker"],
        },
        { skills: [skill("Leap")] },
      ),
    )!;
    expect(r.todo[0].todo).toBe("Get Blade of Night");
  });
});

describe("build checklist, what has to wait", () => {
  beforeAll(() => {
    setPieceData(
      JSON.parse(
        readFileSync(
          join(__dirname, "../../public/data/gloam/pieces.json"),
          "utf-8",
        ),
      ),
    );
  });
  const belt = (name: string) => ({
    name,
    rarity: "Unique",
    base: "Mail Belt",
    category: "Belt",
  });
  const goal = {
    skills: [],
    gear: [
      piece("Belt", belt("Coward's Legacy")),
      piece("Gloves", { base: "Secured Wraps", category: "Gloves" }),
    ],
  };
  it("puts a unique behind what you can do now when it is over your budget", () => {
    const mine = { skills: [], worn: [worn("Belt", belt("Headhunter"))] };
    const prices: Record<string, number> = {
      "Coward's Legacy": 800,
      "Headhunter": 9000,
    };
    const r = compareBuild(cfg(goal, mine), (n) => prices[n] ?? null)!;
    expect(r.todo.map((c) => c.name)).toEqual(["Gloves", "Belt"]);
    expect(r.todo[1]).toMatchObject({
      overBudget: true,
      sells: { name: "Headhunter", ex: 9000 },
    });
    const cheap = compareBuild(cfg(goal, mine), (n) =>
      n === "Headhunter" ? 0.5 : 5,
    )!.todo.find((c) => c.name === "Belt")!;
    expect(cheap.overBudget).toBeUndefined();
    expect(cheap.sells).toBeUndefined();
    expect(cheap.weight).toBe(72);
  });
  it("says from which level you can wear it", () => {
    const at = (level: number) =>
      compareBuild(
        cfg(goal, { skills: [], level, worn: [worn("Ring")] }),
      )!.todo.map((c) => c.why);
    expect(at(74)).toContain(
      "The build wears Secured Wraps. That one needs level 80, so take a lower base for now.",
    );
    expect(at(90)).toContain("The build wears Secured Wraps.");
    expect(at(20)).toContain("The slot is empty. It needs level 40.");
    expect(at(74)).toContain("The slot is empty.");
  });
});

describe("build checklist, nothing known of yours", () => {
  const goal = {
    skills: [skill("Eclipse", ["Persistence"]), skill("Shroud")],
    main: ["Eclipse"],
    gear: [
      piece("Left ring", { mods: [{ key: "life", value: 60 }] }),
      piece("Belt", { rarity: "Unique", name: "Headhunter" }),
      piece("Gloves", { base: "Vaal Wraps" }),
    ],
  };
  it("lists what the build has, with ticks", () => {
    const c = cfg(goal, {}, { level: 84 });
    c.guide!.done = ["Shroud"];
    const r = compareBuild(c, () => 500)!;
    expect(r.todo).toEqual([]);
    expect(r.unseen.map((x) => x.todo)).toEqual([
      "Eclipse with Persistence",
      "Shroud",
      "Left ring: a Steel Ring with life",
      "Gloves: Vaal Wraps",
      "Get Headhunter for your belt",
    ]);
    expect(r.unseen.filter((x) => x.done).map((x) => x.name)).toEqual([
      "Shroud",
    ]);
    expect(r.unseen.at(-1)).toMatchObject({ overBudget: true, why: "" });
  });
  it("compares the pieces you saved and calls the others unseen, not empty", () => {
    const r = compareBuild(
      cfg(goal, { worn: [worn("Left ring", { mods: [mod("str")] })] }),
    )!;
    expect(r.todo.map((x) => x.todo)).toEqual(["Your left ring lacks life"]);
    expect(r.unseen.map((x) => x.name)).toContain("Gloves");
    // read in by a code, the slot really is empty
    const read = compareBuild(
      cfg(goal, { skills: [], worn: [worn("Left ring")] }),
    )!;
    expect(read.unseen).toEqual([]);
    expect(read.todo.map((x) => x.todo)).toContain("Fill your gloves");
  });
});

it("puts the build's pieces in the order of what they do for you", () => {
  const check = (id: string, kind: "gear" | "skill" = "gear") => ({
    id,
    kind,
    name: id,
    todo: id,
    why: "",
    weight: 1,
  });
  const todo = [check("ring"), check("Eclipse", "skill"), check("dagger")];
  const gain = (damage: number) => ({ damage, survival: 0 });
  const at = new Map([
    ["ring", gain(0.1)],
    ["dagger", gain(2)],
  ]);
  const ids = (x: typeof todo) => x.map((c) => c.id);
  expect(ids(byGain(todo, at) as typeof todo)).toEqual([
    "dagger",
    "Eclipse",
    "ring",
  ]);
  expect(ids(byGain(todo, new Map()) as typeof todo)).toEqual(ids(todo));
});
