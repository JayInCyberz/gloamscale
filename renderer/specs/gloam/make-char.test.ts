import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { wornFrom } from "@/web/gloam/build";
import {
  defaultGloam,
  type GloamConfig,
  type TreeSpec,
} from "@/web/gloam/config";
import {
  inputsOf,
  lacksFor,
  makeCharacter,
  staleSince,
  type Stats,
  type Try,
  tune,
} from "@/web/gloam/make-char";
import { ownTree, treeAt } from "@/web/gloam/own-tree";
import { readBuild, readCharacter } from "@/web/gloam/pob";
import { needRes, styleOf } from "@/web/gloam/style";
import {
  ascendStartOf,
  countPoints,
  openTree,
  startOf,
} from "@/web/gloam/tree";

const code = readFileSync("specs/gloam/pob-import.txt", "utf-8").trim();
const data = openTree(
  JSON.parse(readFileSync("public/data/gloam/passive-tree.json", "utf-8")),
);
/** the points closest to the start, as many as asked for */
const near = (from: number, n: number, asc: boolean) => {
  const out = [from];
  for (const at of out)
    for (const to of data.next.get(at) ?? []) {
      const x = data.nodes.get(to)!;
      if (out.length > n) break;
      if (!out.includes(to) && !x.free && !x.only && x.kind !== "s")
        if (Boolean(x.ascendancy) === asc) out.push(to);
    }
  return out.slice(1);
};
const goal: TreeSpec = {
  title: "",
  version: "1_0",
  classId: 4,
  ascendancy: "Shadow1",
  nodes: [
    ...near(startOf(data, "Shadow")!, 110, false),
    [...data.nodes.values()].find((n) => n.kind === "j")!.id,
    ...near(ascendStartOf(data, "Assassin")!, 8, true),
  ],
  sets: {},
  attrs: {},
};
const needs = (cfg: GloamConfig) => ({
  weights: cfg.weights,
  res: { ...needRes(cfg) },
  style: styleOf(cfg),
});

describe("a character from what was read in", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  async function state() {
    const ch = await readCharacter(code);
    const b = await readBuild(code);
    const cfg = defaultGloam();
    cfg.level = 92;
    cfg.worn = ch.gear.map((g) => wornFrom(g.item, g.slot, g));
    cfg.readJewels = [
      {
        node: 0,
        name: "Dim Eye",
        base: "Ruby",
        rarity: "Rare",
        lines: ["5% increased Attack Damage"],
      },
    ];
    cfg.readSkills = ch.info.skills.map((s) => ({
      ...s,
      supports: [],
      sets: [],
    }));
    cfg.guide = {
      name: "A guide",
      importedAt: 1,
      className: b.className,
      ascendancy: b.ascendancy,
      skillSets: b.skillSets,
      skillPick: b.skillPick,
      gearSets: [],
      gearPick: 0,
      done: [],
    };
    cfg.targetTree = {
      name: "A guide",
      importedAt: 1,
      specs: [goal],
      pick: 0,
    };
    return { cfg, ch };
  }

  it("says what is missing", async () => {
    expect(lacksFor(defaultGloam())).toEqual(["weapon", "skill", "guide"]);
    const { cfg } = await state();
    expect(lacksFor(cfg)).toEqual([]);
    cfg.chars[0].className = "Witch";
    expect(lacksFor(cfg)).toEqual(["class"]);
  });
  it("holds your gear, jewels and skills, and the guide's tree and supports", async () => {
    const { cfg, ch } = await state();
    const info = await makeCharacter(cfg, data, needs(cfg));
    expect(info.made).toBe("A guide");
    const back = await readCharacter(info.code!);
    expect(back.gear.map((g) => g.slot).sort()).toEqual(
      ch.gear.map((g) => g.slot).sort(),
    );
    expect(back.info.jewels?.map((j) => j.lines)).toEqual([
      ["5% increased Attack Damage"],
    ]);
    expect(back.info.skills.map((s) => [s.name, s.level])).toEqual(
      ch.info.skills.map((s) => [s.name, s.level]),
    );
    expect(back.info.skills.some((s) => s.supports.length)).toBe(true);
    // but the pages don't take them for yours
    expect(info.skills.some((s) => s.supports.length)).toBe(false);
    // the ones you named take the place of the guide's on that skill
    const [one] = cfg.readSkills!;
    cfg.readSkills![0] = { ...one, supports: ["Conceal"] };
    const named = await makeCharacter(cfg, data, needs(cfg));
    const said = await readCharacter(named.code!);
    const at = (list: typeof info.skills) =>
      list.find((s) => s.name === one.name)?.supports;
    expect(at(said.info.skills)).toEqual(["Conceal"]);
    expect(at(named.skills)).toEqual(["Conceal"]);
  });
  it("is made again after a level up or new numbers, not for another build", async () => {
    const { cfg } = await state();
    const made = await makeCharacter(cfg, data, needs(cfg));
    cfg.character = { ...made, madeOf: inputsOf(cfg) };
    expect(staleSince(cfg)).toBe("");
    cfg.level = 93;
    expect(staleSince(cfg)).not.toBe("");
    cfg.level = 92;
    cfg.res.cold = 71;
    expect(staleSince(cfg)).not.toBe("");
    // someone else's build is open to look at
    cfg.targetTree!.name = "Another guide";
    expect(staleSince(cfg)).toBe("");
    // a code of your own is never replaced
    cfg.targetTree!.name = "A guide";
    delete cfg.character.made;
    expect(staleSince(cfg)).toBe("");
  });
  it("takes no more points than your level gives", async () => {
    const { cfg } = await state();
    const n = countPoints(data, treeAt(data, goal, 60, needs(cfg)));
    expect(n.main + Math.max(...n.sets)).toBeLessThanOrEqual(83);
    expect(n.main + Math.max(...n.sets)).toBeGreaterThan(70);
    expect(n.ascendancy).toBe(4);
  });
  it("closes the gap to your panel", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 38, cold: null, lightning: 2, chaos: 16 };
    cfg.panelStats = { Life: 1800 };
    const bare = {
      life: 1500,
      shield: 0,
      evasion: 900,
      armour: 0,
      fire: 31,
      cold: -11,
      lightning: -20,
      chaos: 16,
    };
    const one = tune(cfg, bare);
    expect(one.lines).toEqual([
      "+300 to maximum Life",
      "+7% to Fire Resistance",
      "+22% to Lightning Resistance",
    ]);
    // the tree's increased life makes 360 of 300
    const gave = { ...bare, life: 1860, fire: 38, lightning: 2 };
    const two = tune(cfg, bare, [{ add: one.add, gave }]);
    expect(two.lines[0]).toBe("+250 to maximum Life");
    expect(two.lines.slice(1)).toEqual(one.lines.slice(1));
    // attributes too, where the engine gave them
    cfg.panelStats = { ...cfg.panelStats!, Int: 80, Str: 30 };
    const attrs = tune(cfg, { ...bare, Int: 56, Str: 40 });
    expect(attrs.lines.slice(0, 2)).toEqual([
      "-10 to Strength",
      "+24 to Intelligence",
    ]);
    cfg.panelStats = { Mana: 815, Spirit: 152 };
    const pools = tune(cfg, { ...bare, mana: 800, spirit: 100 });
    expect(pools.lines.slice(0, 2)).toEqual([
      "+15 to maximum Mana",
      "+52 to Spirit",
    ]);
    // 20 Intelligence brought 40 mana along, which the third look leaves out
    cfg.panelStats = { Mana: 1000, Int: 76 };
    const start = { ...bare, mana: 800, Int: 56 };
    const made = (add: Partial<Stats>) => ({
      ...bare,
      mana: 800 + 1.2 * ((add.mana ?? 0) + 2 * (add.Int ?? 0)),
      Int: 56 + (add.Int ?? 0),
    });
    const tries: Try[] = [];
    for (let n = 0; n < 3; n++) {
      const { add } = tune(cfg, start, tries);
      tries.push({ add, gave: made(add) });
    }
    expect(Math.abs(tries[2].gave.mana! - 1000)).toBeLessThan(1);
  });
  it("goes by your own tree once most of it is marked", () => {
    const cfg = defaultGloam();
    cfg.level = 84;
    const mark = (n: number) => {
      cfg.myTree = { spec: { ...goal, nodes: goal.nodes.slice(0, n) }, at: 1 };
      return ownTree(cfg) != null;
    };
    expect(ownTree(cfg)).toBeNull();
    expect([5, 60, 65, 110].map(mark)).toEqual([false, false, true, true]);
  });
});
