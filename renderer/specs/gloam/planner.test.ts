import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  aimMods,
  bestFor,
  choicesFor,
  craftToward,
  fromBones,
  halfDone,
  hitsIn,
  leastOf,
  rungsFor,
} from "@/web/gloam/aim";
import { basesOf, onMiss, setCraftData } from "@/web/gloam/craft";
import { weightsFor } from "@/web/gloam/kit";
import { defaultGloam } from "@/web/gloam/build";
import {
  baseOf,
  basePicks,
  bestBase,
  setPieceData,
  TREE_ONLY,
  uniqueNamed,
  uniquesFor,
} from "@/web/gloam/pieces";
import {
  aimOf,
  asWorn,
  attrsOf,
  bestPiece,
  cardOf,
  fillSlots,
  LACK_WEIGHT,
  type Wants,
  wantsOf,
  kindIn,
  rarePiece,
  resBeside,
  uniquePiece,
  verdictOf,
  wayPiece,
} from "@/web/gloam/planner";
import { encodePob, planXml } from "@/web/gloam/pob-write";
import { decodePob, readBuild } from "@/web/gloam/pob";
import { askedFor, aimRequest } from "@/web/gloam/aim-shop";
import { setTiers } from "@/web/gloam/tiers";
import { dropPoint, newTree, pathTo, takePoint } from "@/web/gloam/tree-edit";
import { openTree, type TreeData } from "@/web/gloam/tree";
import { type Engine, openEngine } from "../../../main/src/pob/engine";
import type { GuideBuild } from "@/web/gloam/config";
import { ItemCategory } from "@/parser/meta";
import { init } from "@/assets/data";
import { setupTests } from "../vitest.setup";

const data = (name: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
let tree: TreeData;
beforeAll(async () => {
  setupTests();
  await init("en");
  setTiers(data("tiers"));
  setCraftData(data("craft"));
  setPieceData(data("pieces"));
  tree = openTree(data("passive-tree"));
});
const price = (name: string) =>
  /Omen/.test(name)
    ? 20
    : /Perfect/.test(name)
      ? 15
      : /Greater/.test(name)
        ? 3
        : 1;

const RING = [
  "+(80-99) to maximum Life",
  "+(41-45)% to Cold Resistance",
  "+(41-45)% to Lightning Resistance",
  "+(24-27)% to Chaos Resistance",
];
const ring = () => aimMods("Sapphire Ring", "Rings", RING);

describe("the mods you are after", () => {
  it("doesn't guess an element for a caster", () => {
    const weights = weightsFor("Witch");
    const best = bestFor(
      "Runic Fork",
      "Wands",
      82,
      { ...defaultGloam(), weights },
      {},
    );
    const levels = best.filter((m) => /Level of all/.test(m.label));
    expect(levels.map((m) => m.label)).toEqual(["Level of all Spell Skills"]);
  });
  it("finds lines back in the crafting tables, with their tier", () => {
    const { mods, rest } = aimMods("Sapphire Ring", "Rings", [
      "+44% to Cold Resistance",
      "+31% to Fire Resistance",
      "Something no orb brings",
    ]);
    expect(mods.map((m) => [m.side, m.lines[0].key])).toEqual([
      ["s", "coldRes"],
      ["s", "fireRes"],
    ]);
    expect(mods[0].level).toBeGreaterThan(mods[1].level);
    expect(rest).toEqual(["Something no orb brings"]);
  });
  it("says which lines only an Abyss bone brings", () => {
    const got = fromBones("Moon Dagger", [
      "70% increased damage with Shades",
      "Grants nothing anyone knows",
    ]);
    expect(got.bones).toEqual([
      {
        line: "70% increased damage with Shades",
        mod: "(60-79)% increased damage with Shades",
        lord: "Kurgal",
        omen: "Omen of the Blackblooded",
      },
    ]);
    expect(got.none).toEqual(["Grants nothing anyone knows"]);
  });
  it("tells a mod with two lines from two mods", () => {
    const two = choicesFor("Assassin Garb", "Body Armours").find((c) =>
      c.tiers.some((t) => t.shown.length === 2),
    )!;
    const low = two.tiers
      .at(-1)!
      .shown.map((l) => l.replace(/\((\d+)-\d+\)/g, "$1"));
    const { mods, rest } = aimMods("Assassin Garb", "Body Armours", low);
    expect(rest).toEqual([]);
    expect(mods).toHaveLength(1);
    expect(mods[0].id).toBe(two.id);
  });
  it("counts a lower tier on the way, and only the real one at the end", () => {
    const { mods } = ring();
    const [good, best] = rungsFor(mods);
    expect([good.need, best.need]).toEqual([3, 4]);
    const lines = ["+30% to Cold Resistance", "+44% to Lightning Resistance"];
    expect(hitsIn(mods, good, "Sapphire Ring", "Rings", lines)).toHaveLength(2);
    expect(hitsIn(mods, best, "Sapphire Ring", "Rings", lines)).toHaveLength(1);
    const cold = mods.find((m) => m.lines[0].key === "coldRes")!;
    const least = leastOf(cold, good, choicesFor("Sapphire Ring", "Rings"));
    expect(least.level).toBeLessThan(cold.level);
  });
});

describe("crafting towards it", () => {
  const go = (need: number, share: number) => {
    const { mods } = ring();
    return craftToward(
      "Sapphire Ring",
      "Rings",
      82,
      mods,
      { id: "good", need, share },
      price,
      2,
    );
  };
  it("says what to do with each way it can end, adding up to all of them", () => {
    const c = go(2, 0.6)!;
    expect(c.ways[0].chance).toBeGreaterThan(0.05);
    expect(c.ends.reduce((a, e) => a + e.often, 0)).toBeCloseTo(1, 5);
    expect(c.ends[0]).toMatchObject({ has: 2, do: "stop" });
    // nothing you want on it is worth nothing more
    expect(c.ends.find((e) => e.has === 0)?.do ?? "bin").toBe("bin");
    for (const e of c.ends.filter((x) => x.do === "on")) {
      expect(e.hold).toBeGreaterThan(2);
      expect(e.plan!.steps.length).toBeGreaterThan(0);
    }
    expect(c.tries.most).toBeGreaterThanOrEqual(c.tries.half);
    expect(c.stopAt).toBeCloseTo(c.tries.most * (c.ways[0].cost + 2), 5);
  });
  it("costs more the more you ask for", () => {
    expect(go(3, 0.6)!.ways[0].total).toBeGreaterThan(
      go(2, 0.6)!.ways[0].total,
    );
    const hard = go(4, 1);
    expect(
      hard === null || hard.ways[0].total > go(3, 0.6)!.ways[0].total,
    ).toBe(true);
  });
  it("words the misses in your mods, not in points", () => {
    const { route } = go(3, 0.6)!;
    const said = route.branches
      .map((_, i) => onMiss(route, i, String))
      .join(" ");
    expect(said).not.toMatch(/fit is/);
    expect(said).toMatch(/base/);
  });
  it("finishes a half-done one far more often", () => {
    const { mods } = ring();
    const [good] = rungsFor(mods);
    const half = halfDone("Sapphire Ring", "Rings", 82, mods, good, price)!;
    expect(half.has).toHaveLength(2);
    expect(half.craft.ways[0].chance).toBeGreaterThan(
      go(3, 0.6)!.ways[0].chance,
    );
  });
});

describe("bases, uniques and the best rare", () => {
  it("knows a base and which one suits a class", () => {
    expect(baseOf("Assassin Garb")?.kind).toBe("Body Armour");
    expect(
      baseOf("Tower Shield") ?? bestBase("Tower Shield", "Warrior", 90),
    ).toBeTruthy();
    const best = bestBase("Body Armour", "Shadow", 90)!;
    expect(best.needs[0]).toBeLessThan(20);
    expect(bestBase("Body Armour", "Shadow", 30)!.level).toBeLessThanOrEqual(
      30,
    );
  });
  it("offers only uniques you can wear", () => {
    const all = uniquesFor("Set I main hand", "Shadow", 60, ["Dagger"]);
    expect(all.map((u) => u.name)).toContain("Winter's Bite");
    expect(all.map((u) => u.name)).not.toContain("Belmund's Bane");
    const p = uniquePiece("Set I main hand", uniqueNamed("Winter's Bite")!)!;
    expect(p).toMatchObject({ name: "Winter's Bite", rarity: "Unique" });
    expect(kindIn("Set I main hand", { className: "Monk", gear: [p] })).toBe(
      "Dagger",
    );
  });
  it("fills resistances only up to the cap", () => {
    const cfg = defaultGloam();
    const full = { cold: 75, lightning: 75, fire: 75, chaos: 75 };
    const none = { cold: -60, lightning: -60, fire: -60, chaos: 0 };
    const res = (r: typeof full) =>
      bestFor("Sapphire Ring", "Rings", 82, cfg, r).filter(
        (m) => m.lines[0].els.length,
      ).length;
    expect(res(none)).toBeGreaterThan(0);
    expect(res(full)).toBe(0);
  });
  it("fills what the build lacks, then stops weighing it", () => {
    const cfg = defaultGloam();
    const build = { className: "Shadow", gear: [] as any[], level: 90 };
    const fill = (wants: Wants, key: "dex" | "spirit", slots: string[]) => {
      build.gear = [];
      const asked: number[] = [];
      const got = fillSlots(
        slots,
        wants,
        () => null,
        (slot, weights) => {
          asked.push(weights[key]);
          const p = bestPiece(slot, build, { ...cfg, weights });
          if (p) build.gear = [...build.gear.filter((g) => g.slot !== slot), p];
          return p;
        },
        cfg.weights,
      );
      const n = [...got.values()].reduce(
        (n, p) => n + (attrsOf(p)[key] ?? 0),
        0,
      );
      return { n, asked };
    };
    const jewellery = ["Left ring", "Right ring", "Amulet"];
    expect(fill({}, "dex", jewellery).n).toBe(0);
    const short = fill({ dex: { need: 98, have: 72 } }, "dex", jewellery);
    expect(short.n).toBeGreaterThanOrEqual(26);
    expect(short.asked[0]).toBe(LACK_WEIGHT);
    // once the pieces make the 26 up, the others go back to normal
    expect(short.asked.at(-1)).toBe(cfg.weights.dex);
    // buffs that ask for more Spirit than the build has
    expect(fill({}, "spirit", ["Amulet"]).n).toBe(0);
    const spirit = fill({ spirit: { need: 60, have: 30 } }, "spirit", [
      "Amulet",
    ]);
    expect(spirit.n).toBeGreaterThan(0);
    expect(
      wantsOf(
        {
          Str: { need: 5, have: 9 },
          Dex: { need: 98, have: 72 },
          Int: { need: 0, have: 33 },
        },
        { spirit: 30, spiritLeft: -30 },
      ),
    ).toMatchObject({
      dex: { need: 98, have: 72 },
      spirit: { need: 60, have: 30 },
    });
    expect(
      wantsOf({} as any, { spirit: 38, spiritLeft: 38 }).spirit,
    ).toBeUndefined();
    // what a replaced piece gave has to be made up, even with some to spare
    const old = bestPiece("Amulet", build, {
      ...cfg,
      weights: { ...cfg.weights, dex: 15 },
    })!;
    const gave = attrsOf(old).dex!;
    expect(gave).toBeGreaterThan(10);
    const was: number[] = [];
    const swap = (have: number) =>
      fillSlots(
        ["Amulet"],
        { dex: { need: 98, have } },
        () => old,
        (_, w) => (was.push(w.dex), null),
        cfg.weights,
      );
    swap(98 + gave);
    expect(was[0]).toBe(cfg.weights.dex);
    swap(98 + gave - 1);
    expect(was[2]).toBe(LACK_WEIGHT);
  });
  it("gives a belt whose own line works with the weapon in hand", () => {
    const cfg = defaultGloam();
    const belt = (className: string) =>
      bestPiece("Belt", { className, gear: [], level: 90 }, cfg)!.base;
    expect(belt("Shadow")).not.toBe("Loaded Belt");
    expect(belt("Shadow")).not.toBe("Invoking Belt");
    expect(belt("Mercenary")).toBe("Loaded Belt");
    expect(belt("Witch")).not.toBe("Forking Belt");
  });
  it("has at most three on each side, and reads as a real item", () => {
    const cfg = defaultGloam();
    const build = { className: "Shadow", gear: [], level: 90 };
    for (const slot of [
      "Helmet",
      "Body armour",
      "Boots",
      "Left ring",
      "Set I main hand",
    ]) {
      const p = bestPiece(slot, build, cfg)!;
      const aim = aimOf(p, cfg.weights)!;
      expect(aim.rest, slot).toEqual([]);
      for (const side of ["p", "s"])
        expect(
          aim.mods.filter((m) => m.side === side).length,
        ).toBeLessThanOrEqual(3);
      const way = wayPiece(aim)!;
      expect(cardOf(way.text!).explicits.length).toBeLessThan(
        cardOf(p.text!).explicits.length,
      );
      expect(asWorn(p)!.slot).toBe(slot);
    }
    expect(kindIn("Set I off hand", { className: "Shadow", gear: [] })).toBe(
      "Dagger",
    );
    expect(
      kindIn("Set I off hand", { className: "Monk", gear: [] }),
    ).toBeNull();
    const p = rarePiece("Left ring", "Sapphire Ring", ring().mods)!;
    expect(resBeside("Helmet", [p]).lightning).toBe(-60 + 43);
    expect(resBeside("Left ring", [p]).lightning).toBe(-60);
  });
});

describe("what to do about a piece", () => {
  const base = {
    have: 0,
    need: 3,
    craft: 10,
    stopAt: 40,
    buy: null as number | null,
    searched: false,
    half: false,
    budget: 50,
    ssf: false,
    fmt: (n: number) => `${Math.round(n)} ex`,
  };
  const kind = (more: Partial<Record<keyof typeof base, unknown>>) =>
    verdictOf({ ...base, ...more } as Parameters<typeof verdictOf>[0]).kind;
  it("weighs crafting against buying, with room for bad luck", () => {
    expect(kind({ have: 3 })).toBe("have");
    expect(kind({ searched: true, buy: 12 })).toBe("buy");
    expect(kind({ searched: true, buy: 20 })).toBe("craft");
    expect(kind({ searched: true, buy: 80, craft: null })).toBe("save");
    expect(kind({ craft: 100, searched: true })).toBe("save");
    expect(kind({ craft: null, half: true })).toBe("half");
    expect(kind({})).toBe("look");
    expect(kind({ ssf: true })).toBe("craft");
  });
  it("never sends a self-found character to the market", () => {
    for (const craft of [null, 10])
      expect(
        JSON.stringify(verdictOf({ ...base, ssf: true, craft })),
      ).not.toMatch(/buy|listing/i);
  });
});

describe("the search for it", () => {
  it("asks for three mods at most, at rolls that still count", () => {
    const p = rarePiece("Left ring", "Sapphire Ring", ring().mods)!;
    const aim = aimOf(p, defaultGloam().weights)!;
    const asked = askedFor(aim, aim.rungs[1]);
    expect(asked).toHaveLength(3);
    for (const a of asked) expect(a.min).toBeGreaterThan(0);
    const req = aimRequest(
      aim,
      aim.rungs[0],
      ItemCategory.Ring,
      { character: null, level: 1 },
      "securable",
    );
    expect(req.query.stats).toHaveLength(1);
    expect(JSON.stringify(req)).toContain("pseudo");
  });
});

describe("the passive tree by hand", () => {
  it("takes the shortest way, and gives back what hangs on a point", () => {
    let spec = newTree(tree, "Shadow", "Assassin")!;
    const far = [...tree.nodes.values()].find((n) => {
      const p = n.kind === "n" && !n.ascendancy && pathTo(tree, spec, n.id, 0);
      return p && p.length > 3 && p.length < 8;
    })!;
    const path = pathTo(tree, spec, far.id, 0)!;
    spec = takePoint(tree, spec, far.id, 0);
    expect(spec.nodes).toEqual(path);
    expect(dropPoint(tree, spec, path[1]).nodes).toEqual(path.slice(0, 1));
    const asc = [...tree.nodes.values()].find(
      (n) => n.ascendancy === "Assassin" && n.kind !== "s",
    )!;
    expect(pathTo(tree, spec, asc.id, 1)).not.toBeNull();
    const other = [...tree.nodes.values()].find(
      (n) => n.ascendancy === "Titan" && n.kind !== "s",
    )!;
    expect(pathTo(tree, spec, other.id, 0)).toBeNull();
  });
});

describe("the build as a Path of Building code", () => {
  const read = (f: string) =>
    readFileSync(path.join(__dirname, f), "utf8").trim();
  let pob: Engine;
  beforeAll(async () => {
    pob = await openEngine(path.join(__dirname, "../../../main/pob"));
  }, 60_000);
  const open = (xml: string) =>
    pob.ask({ do: "open", xml, worn: [], enemy: "Pinnacle" });

  async function guideOf(code: string): Promise<GuideBuild> {
    const b = await readBuild(code);
    return {
      ...b,
      name: "x",
      importedAt: 0,
      code,
      done: [],
      gearSets: b.gearSets.map((s) => ({
        ...s,
        gear: s.gear.map((g) => ({
          slot: g.slot,
          name: "",
          base: g.item.info.refName,
          rarity: g.item.rarity!,
          mods: [],
          text: g.item.rawText,
        })),
      })),
    };
  }
  it("leaves a build you didn't change as it was", async () => {
    const code = read("pob-import.txt");
    const guide = await guideOf(code);
    const was = open(await decodePob(code));
    const is = open(await planXml({ guide, tree: null, level: guide.level! }));
    expect(is.unread).toEqual([]);
    expect(is.skills.map((s) => s.name)).toEqual(was.skills.map((s) => s.name));
    is.skills.forEach((s, i) =>
      expect(s.own).toBeCloseTo(was.skills[i].own, 1),
    );
  });
  it("takes a changed ring and other skills over", async () => {
    const code = read("pob-import.txt");
    const guide = await guideOf(code);
    const set = guide.gearSets[guide.gearPick];
    const flat = choicesFor("Sapphire Ring", "Rings").find((c) =>
      /Physical Damage/.test(c.tiers[0].shown[0]),
    )!;
    const p = rarePiece("Left ring", "Sapphire Ring", [flat.tiers[0]])!;
    const best = (xml: string) =>
      Math.max(
        ...open(xml)
          .skills.filter((s) => !s.once)
          .map((s) => s.own),
      );
    const plan = () => planXml({ guide, tree: null, level: 90 });
    const before = best(await plan());
    set.gear = [
      ...set.gear.filter((g) => g.slot !== "Left ring"),
      { ...p, own: true },
    ];
    expect(best(await plan())).toBeGreaterThan(before);
    const skills = guide.skillSets[guide.skillPick];
    skills.skills = [
      {
        name: "Spark",
        level: 20,
        quality: 0,
        supports: ["Controlled Destruction"],
        sets: [1, 2, 3],
      },
    ];
    skills.own = true;
    const xml = await plan();
    expect(open(xml).skills.some((s) => s.name.startsWith("Spark"))).toBe(true);
    // and it reads back the same, through a code
    const back = await readBuild(await encodePob(xml));
    expect(back.skillSets[back.skillPick].skills[0]).toMatchObject({
      name: "Spark",
      supports: ["Controlled Destruction"],
    });
    expect(
      back.gearSets[back.gearPick].gear.some(
        (g) => g.slot === "Left ring" && /Physical/.test(g.item.rawText),
      ),
    ).toBe(true);
  });
  it("works for a build made from nothing", async () => {
    const cfg = defaultGloam();
    const build = { className: "Shadow", gear: [], level: 90 };
    const guide: GuideBuild = {
      name: "Mine & <yours>",
      importedAt: 0,
      className: "Shadow",
      ascendancy: "Assassin",
      level: 90,
      skillSets: [
        {
          title: "Skills",
          main: ["Shadow Assault"],
          own: true,
          skills: [
            {
              name: "Shadow Assault",
              level: 20,
              quality: 0,
              supports: ["Rapid Attacks I"],
              sets: [1, 2, 3],
            },
          ],
        },
      ],
      skillPick: 0,
      gearSets: [
        {
          title: "Gear",
          unread: [],
          gear: ["Set I main hand", "Helmet", "Body armour"].map((s) =>
            bestPiece(s, build, cfg)!,
          ),
        },
      ],
      gearPick: 0,
      done: [],
    };
    const xml = await planXml({
      guide,
      tree: newTree(tree, "Shadow", "Assassin"),
      level: 90,
    });
    const { skills, unread, level } = open(xml);
    expect(unread).toEqual([]);
    expect(level).toBe(90);
    const s = skills.find((x) => x.name === "Shadow Assault")!;
    expect(s.own).toBeGreaterThan(0);
    expect(s.supports).toEqual(["Rapid Attacks I"]);
  });
});

describe("bases to craft on", () => {
  const picks = (kind: string, level = 91) =>
    basePicks(kind, basesOf(kind), "Assassin", level);
  const all = (kind: string) => {
    const { yours, others } = picks(kind);
    return [...yours.map((b) => b.name), ...others];
  };
  it("leaves out what nobody can find as a white one", () => {
    expect(all("Ring")).toContain("Sapphire Ring");
    for (const n of ["Ring", "Golden Hoop"])
      expect(all("Ring")).not.toContain(n);
    expect(all("Helmet")).not.toContain("Golden Visage");
    expect(all("Dagger")).not.toContain("Ethereal Blade");
  });
  it("starts from nothing that only the Genesis Tree makes", () => {
    const { yours, others } = picks("Ring", 90);
    expect(yours.map((b) => b.name)).not.toContain("Kinetic Ring");
    expect(others).toContain("Kinetic Ring");
    expect(TREE_ONLY.has(bestBase("Belt", "Shadow", 90)!.name)).toBe(false);
  });
  it("puts the best for your class and level first", () => {
    const { yours } = picks("Body Armour");
    expect(yours.length).toBe(12);
    // a Shadow has little strength
    expect(yours.every((b) => b.needs[0] < 20)).toBe(true);
    expect(picks("Body Armour", 10).yours.every((b) => b.level <= 10)).toBe(
      true,
    );
  });
  it("counts the attributes you have, whatever your class", () => {
    const strong = basePicks(
      "Body Armour",
      basesOf("Body Armour"),
      "Assassin",
      91,
      [200, 0, 0],
    );
    expect(strong.yours.some((b) => b.needs[0] >= 20)).toBe(true);
  });
  it("lists each once", () => {
    const got = all("Boots");
    expect(new Set(got).size).toBe(got.length);
  });
});
