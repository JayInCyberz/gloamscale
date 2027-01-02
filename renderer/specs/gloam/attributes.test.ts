import { signed } from "@/web/gloam/gains";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { mainSkill } from "@/web/gloam/style";
import {
  type Attributes,
  pointsAt,
  shortLines,
  shortOf,
  suggest,
  type Suggestion,
} from "@/web/gloam/suggest";
import { tradeIdOf } from "@/web/gloam/shop";
import { init } from "@/assets/data";
import { setupTests } from "@specs/vitest.setup";
import { stepSurvival } from "@/web/gloam/step-gains";
import { takesRunes } from "@/web/gloam/gains";

const you = (empty = 0) => {
  const cfg = defaultGloam();
  cfg.level = 74;
  cfg.character = {
    importedAt: 0,
    level: 74,
    className: "Shadow",
    ascendancy: "",
    stats: { Str: 56, ReqStr: 5, Dex: 72, ReqDex: 98, Int: 90, ReqInt: 78 },
    skills: [],
    unread: [],
  };
  cfg.worn = [
    { slot: "Belt", name: "x", mods: [], rarity: "Unique" },
    {
      slot: "Boots",
      name: "y",
      mods: [],
      rarity: "Unique",
      sockets: { empty, current: 1, max: 1 },
    },
  ];
  return cfg;
};
const step = (now?: Attributes, empty = 0) =>
  suggest(you(empty), undefined, now).find((s) => s.id === "req-Dex");
const at = (have: number, need: number, nodes = 0, off: string[] = []) => ({
  have,
  need,
  nodes,
  off,
});

beforeAll(async () => {
  await setupTests();
  await init("en");
});

describe("why a piece of gear", () => {
  it("speaks of the resistance its search asks for", () => {
    const cfg = you();
    cfg.character!.stats = {};
    cfg.res = { fire: 30, cold: -10, lightning: -20, chaos: 0 };
    const uniq = (slot: string) => ({
      slot,
      name: slot,
      mods: [],
      rarity: "Unique" as const,
    });
    cfg.worn = [
      ...["Helmet", "Body armour", "Boots", "Belt", "Amulet"].map(uniq),
      ...["Left ring", "Right ring", "Set I main hand"].map(uniq),
      { slot: "Gloves", name: "Ash Grip", mods: [], rarity: "Rare" },
    ];
    const gloves = suggest(cfg).find((s) => s.id === "gear-Gloves")!;
    const [first] = gloves.want!.must;
    const el = first.key === "coldRes" ? "cold" : "lightning";
    expect(gloves.because).toContain(`${el} hits do about`);
    const other = el === "cold" ? "lightning" : "cold";
    expect(gloves.because).toContain(
      `On top of it the search takes ${other} resistance or life`,
    );
  });
});

describe("spare passive points", () => {
  it("says when one weapon set has points left that cost the other nothing", () => {
    const step = (setPoints?: [number, number], second = true) => {
      const cfg = you();
      Object.assign(cfg.character!, { level: 74, treePoints: 97, setPoints });
      const hand = { name: "Dirk", mods: [], rarity: "Rare" as const };
      cfg.worn = [
        { ...hand, slot: "Set I main hand" },
        ...(second ? [{ ...hand, slot: "Set II main hand" }] : []),
      ];
      return suggest(cfg).find((x) => x.id === "set-points");
    };
    expect(step([20, 18])!.title).toBe(
      "Weapon set II has 2 free passive points",
    );
    expect(step([3, 4])!.title).toBe("Weapon set I has 1 free passive point");
    expect(step([20, 20])).toBeUndefined();
    expect(step([0, 0])).toBeUndefined();
    expect(step(undefined)).toBeUndefined();
    // nothing to hold in the second set
    expect(step([20, 18], false)).toBeUndefined();
  });
  const points = (treePoints: number | undefined, level = 74) => {
    const cfg = you();
    cfg.character!.level = level;
    cfg.character!.treePoints = treePoints;
    // levelled since: the points spent in the game are not in the code
    cfg.level = level + 6;
    return suggest(cfg).find((s) => s.id === "points");
  };
  it("counts levels and the campaign's quests, as Path of Building does", () => {
    expect(pointsAt(74)).toBe(97);
    expect(pointsAt(40)).toBe(47);
    expect(pointsAt(1)).toBe(0);
  });
  it("says when the tree leaves points unspent", () => {
    const step = points(85)!;
    expect(step.title).toBe("Spend your 12 spare passive points");
    expect(step.why).toBe(
      "The tree in your code uses 85. At level 74 you have 97: 73 from levels and 24 from the campaign's quests, if you did them all. Some can go to the attributes above.",
    );
    // it can pay for what is switched off, so it comes after it
    const ids = suggest(
      Object.assign(you(), {
        character: { ...you().character!, treePoints: 85 },
      }),
    ).map((s) => s.id);
    expect(ids.indexOf("points")).toBe(ids.indexOf("req-Dex") + 1);
  });
  it("not for one or none, a tree left out, or none known", () => {
    expect(points(96)).toBeUndefined();
    expect(points(0)).toBeUndefined();
    expect(points(20)).toBeUndefined();
    expect(points(undefined)).toBeUndefined();
  });
});

describe("spirit", () => {
  it("says when the buffs ask for more Spirit than you have", () => {
    const cfg = you();
    cfg.character!.stats.SpiritUnreserved = -25;
    expect(suggest(cfg).find((s) => s.id === "spirit-short")).toMatchObject({
      title: "Free 25 Spirit",
    });
    cfg.character!.stats.SpiritUnreserved = 0;
    expect(suggest(cfg).find((s) => s.id === "spirit-short")).toBeUndefined();
  });
  it("names what to leave out once the engine tried it", () => {
    const cfg = you();
    cfg.character!.stats.SpiritUnreserved = -25;
    const spirit = {
      over: 58,
      spirit: 152,
      out: ["Direstrike II on Ghost Dance"],
      supports: true,
      says: "",
    };
    const adds = { rune: () => undefined, level: () => undefined, spirit };
    const steps = suggest(cfg, undefined, undefined, adds);
    expect(steps.some((s) => s.id === "spirit-short")).toBe(false);
    expect(steps.find((s) => s.id === "spirit-fit")).toMatchObject({
      group: "cheap",
      title: "Leave out Direstrike II on Ghost Dance",
    });
  });
});

describe("missing attributes", () => {
  it("says what a planned build lacks", () => {
    const fine = at(10, 10);
    expect(
      shortLines({
        Str: fine,
        Dex: at(72, 98, 0, ["Shadow Assault"]),
        Int: at(40, 61, 0, ["Support gems", "Ornate Knife,Main Hand"]),
      }),
    ).toEqual([
      "Shadow Assault needs 98 Dexterity and the build has 72, so it is switched off. That is 6 attribute points on the passive tree.",
      "Your support gems and Ornate Knife need up to 61 Intelligence and the build has 40, so they are switched off. That is 5 attribute points on the passive tree.",
    ]);
    expect(shortLines({ Str: fine, Dex: fine, Int: fine })).toEqual([]);
  });

  it("names each attribute something you use is switched off for", () => {
    const fine = { need: 10, have: 10 };
    const at = { Str: fine, Dex: { need: 98, have: 72 }, Int: fine };
    expect(shortOf(at as unknown as Attributes)).toBe("Dexterity");
    expect(shortOf({ ...at, Dex: fine } as unknown as Attributes)).toBe("");
  });

  it("goes by the import until the engine has answered", () => {
    expect(step()).toMatchObject({
      title: "Get 26 more Dexterity",
      why: "Something you use needs 98 and you have 72, so it is switched off. 6 attribute points on the passive tree fix it. Or fill your empty gloves slot with a piece that has it.",
    });
  });
  it("names what is off, and points you can move over", () => {
    const now = {
      Str: at(56, 5, 4),
      Int: at(90, 78, 9),
      Dex: at(72, 98, 0, ["Dread Bite, Ornate Knife", "Shadow Assault"]),
    };
    expect(step(now)!.why).toBe(
      "Dread Bite and Shadow Assault need up to 98 and you have 72, so they are switched off. Change 4 attribute points on the passive tree from Strength to Dexterity: you have 56 Strength and need 5. 2 more points to go after that. Or fill your empty gloves slot with a piece that has it.",
    );
  });
  it("is gone once you have enough, whatever the import said", () => {
    const now = { Str: at(56, 5), Int: at(90, 78), Dex: at(98, 98) };
    expect(step(now)).toBeUndefined();
  });
  it("knows the runes for it when there are sockets enough", () => {
    expect(step(undefined, 3)!.why).toContain(
      "Or 3 Greater Adept Runes in empty sockets: 12 each.",
    );
    // one rune leaves you 14 short, so it is no way out
    expect(step(undefined, 1)!.why).not.toMatch(/Rune/);
    const cfg = you(1);
    cfg.character!.stats!.ReqDex = 80;
    const one = suggest(cfg).find((s) => s.id === "req-Dex")!;
    expect(one.why).toContain(
      "Or a Greater Adept Rune in an empty socket: it adds 12.",
    );
    // the sockets Dexterity takes are gone for Intelligence
    const both = you(3);
    both.character!.stats!.ReqInt = 100;
    const int = suggest(both).find((s) => s.id === "req-Int")!;
    expect(int.why).not.toMatch(/Rune/);
  });
});

describe("a slot the app can't read", () => {
  it("isn't called empty", () => {
    const cfg = you();
    const empty = () => suggest(cfg).some((s) => /empty gloves/.test(s.title));
    cfg.res = { cold: 0, fire: 0, lightning: 0, chaos: 0 };
    expect(empty()).toBe(true);
    cfg.character!.unread = ["Gloves (Plague Hold)"];
    expect(empty()).toBe(false);
  });
});

describe("how a gain is said", () => {
  it("turns to times from eleven times on", () => {
    expect(signed(0.061)).toBe("+6.1%");
    expect(signed(9.2)).toBe("+920%");
    expect(signed(10)).toBe("×11");
    expect(signed(1225.4)).toBe("×1,226");
  });
});

describe("a missing attribute and an empty slot", () => {
  it("asks the piece for the empty slot for it", () => {
    const cfg = you();
    cfg.res = { cold: 0, fire: 0, lightning: 0, chaos: 0 };
    const steps = suggest(cfg);
    const dex = steps.find((s) => s.id === "req-Dex")!;
    expect(dex.want).toBeUndefined();
    expect(dex.why).toContain(
      "Or fill your empty gloves slot with a piece that has it.",
    );
    const gloves = steps.find((s) => s.id === "gear-Gloves")!;
    expect(gloves.want!.must).toContainEqual(
      expect.objectContaining({ key: "dex", min: 26 }),
    );
    expect(gloves.because).toContain("asks for 26 Dexterity on it");
  });
});

describe("a skill that asks for a shield", () => {
  it("takes a tower shield for one", () => {
    const cfg = you();
    cfg.character!.skills = [
      {
        name: "Shield Wall",
        level: 9,
        quality: 0,
        supports: ["a", "b"],
        sets: [1],
      },
    ];
    const hold = (category: string) => {
      cfg.worn[1] = { slot: "Set I off hand", name: "z", mods: [], category };
      return suggest(cfg).find((s) => s.id === "weapon-Shield Wall")?.title;
    };
    expect(hold("Shield")).toBeUndefined();
    expect(hold("Dagger")).toBe("Shield Wall needs a shield");
  });
});

describe("the rune for a weapon", () => {
  const armed = () => {
    const cfg = you();
    cfg.worn.push({
      slot: "Set I main hand",
      name: "Dread Bite",
      category: "Dagger",
      rarity: "Unique",
      mods: [],
      sockets: { empty: 2, current: 2, max: 2 },
    });
    return cfg;
  };
  const rune = (more: Record<string, number>) =>
    suggest(armed(), undefined, undefined, {
      rune: (_, name) => more[name],
      level: () => undefined,
    }).find((s) => s.id === "rune-Set I main hand")!;
  it("is the one that does most for the whole build", () => {
    const s = rune({
      "Greater Glacial Rune": 0.05,
      "Greater Storm Rune": 0.12,
      "Greater Desert Rune": 0.06,
      "Greater Iron Rune": 0,
    });
    expect(s.title).toBe("Put 2 Greater Storm Runes in your main hand (set I)");
    expect(s.count).toBe(2);
    expect(s.why).toBe(
      "2 sockets are empty. It gives +12% damage for each, with your whole build counted.",
    );
    expect(s.because).toContain("Greater Iron Rune nothing");
  });
  it("is an estimate until all of them are known", () => {
    expect(rune({ "Greater Storm Rune": 0.12 }).why).not.toContain("whole");
  });
});

describe("added damage", () => {
  const first = (cold: number, mine: string[] = []) => {
    const cfg = you();
    cfg.play.main = "Shadow Assault";
    // no ring is asked for to bring Dexterity
    cfg.character!.stats.Dex = 120;
    cfg.character!.skills = [
      { name: "Shadow Assault", level: 9, quality: 0, supports: [], sets: [1] },
    ];
    cfg.worn = ["Left ring", "Right ring", "Gloves"].map((slot) => ({
      slot,
      name: slot,
      rarity: "Rare",
      mods: mine.includes(slot)
        ? [
            {
              text: "",
              key: "flatCold",
              els: [],
              value: 9,
              quality: 1,
              demand: 0,
            },
          ]
        : [],
    }));
    const steps = suggest(cfg, undefined, undefined, {
      rune: () => undefined,
      level: () => undefined,
      line: (text) => (text.includes("Cold") ? cold : cold / 3),
    });
    return steps.find((s) => s.group === "gear")!;
  };
  it("goes before resistances when it helps you far more", () => {
    const s = first(1.4);
    expect(s.title).toBe(
      "Get a ring with added damage in place of your right ring",
    );
    expect(s.why).toContain("flat cold gives +140% damage");
    // only what does at least half as much
    expect(s.want!.any.map((x) => x.key)).toEqual(["flatCold"]);
    expect(tradeIdOf("flatCold", "Right ring")).toBe(
      "explicit.stat_4067062424",
    );
    expect(first(1.4, ["Right ring"]).title).toContain("your left ring");
    expect(first(1.4, ["Left ring", "Right ring"]).title).toBe(
      "Get gloves with added damage",
    );
  });
  it("lets a better weapon go first when that does more", () => {
    const cfg = you();
    cfg.worn = ["Set I main hand", "Set I off hand"].map((slot) => ({
      slot,
      name: slot,
      category: "Dagger",
      rarity: "Rare",
      mods: [],
    }));
    const steps = (more: number, base = {}) =>
      suggest(cfg, undefined, undefined, {
        rune: () => undefined,
        level: () => undefined,
        weapon: (slot) =>
          slot.endsWith("off hand") ? { more, ...base } : { more: 0.1 },
      }).filter((s) => s.group === "gear");
    expect(steps(2)[0]).toMatchObject({
      title: "Replace your off hand (set I)",
      why: expect.stringMatching(/^A fair rare one .* about \+200% damage/),
    });
    expect(steps(0.1)[0].why).not.toContain("fair");
    const [moon] = steps(7, {
      base: "Crescent Dagger",
      plain: 2,
      says: "each strike counts as Empowered",
    });
    expect(moon.why).toMatch(
      /^A fair rare Crescent Dagger gives about \+700% damage, .*; on another base it is about \+200%/,
    );
    expect(moon.because).toContain("Empowered");
    expect(moon.want?.base).toBe("Crescent Dagger");
    expect(moon.plain).toBeUndefined();
    const [white] = steps(7, { base: "Crescent Dagger", plain: 2, bare: 5 });
    expect(white.why).toContain(
      "Even a white one without mods gives about +500%",
    );
    expect(white.plain).toBe(true);
  });
  it("spends nothing more on a weapon that goes, but for a cheap good rune", () => {
    const cfg = you();
    cfg.budgetEx = 20;
    cfg.worn = [
      {
        slot: "Set I main hand",
        name: "Old Knife",
        category: "Dagger",
        rarity: "Rare",
        quality: 0,
        sockets: { empty: 1, current: 1, max: 2 },
        mods: [],
      },
    ];
    const ids = (rune: number, ex: number) =>
      suggest(cfg, () => ex, undefined, {
        rune: () => rune,
        level: () => undefined,
        weapon: () => ({ more: 2 }),
      }).map((s) => s.id);
    expect(ids(0.5, 1)).toEqual(
      expect.arrayContaining(["rune-Set I main hand", "gear-Set I main hand"]),
    );
    const gloves = {
      ...cfg.worn[0],
      slot: "Gloves",
      category: "Gloves",
      rarity: "Unique",
      quality: 20,
    };
    cfg.worn.push(gloves);
    cfg.res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    const runes = (rune: number) =>
      ids(rune, 1).filter((id) => id.startsWith("rune-"));
    expect(runes(0.5)[0]).toBe("rune-Set I main hand");
    expect(runes(0.5)[1]).toBe("rune-Gloves-0");
    cfg.worn.pop();
    for (const list of [ids(0.5, 1), ids(0.5, 10), ids(0.1, 1)])
      expect(list).not.toContain("quality");
    expect(ids(0.5, 10)).not.toContain("rune-Set I main hand");
    expect(ids(0.1, 1)).not.toContain("rune-Set I main hand");
  });
  it("is no step of its own on a good weapon", () => {
    expect(first(0.1).title).not.toContain("added damage");
  });
});

describe("what a step does for how long you live", () => {
  it("counts on the steps above it", () => {
    const step = (id: string, from: number, to: number, life = 0) =>
      ({
        id,
        gains: [{ el: "fire", from, to }],
        brings: { life, es: 0 },
      }) as unknown as Suggestion;
    const me = {
      res: { fire: 0, cold: 0, lightning: 0, chaos: 0 },
      worn: [],
      stats: { Life: 1000 },
    };
    const found = stepSurvival(
      [step("a", 0, 30), step("b", 30, 60), step("c", 60, 60, 100)],
      me,
    );
    expect(found.a).toBeCloseTo(5 / 4.7 - 1);
    expect(found.b).toBeCloseTo(4.7 / 4.4 - 1);
    expect(found.c).toBeCloseTo(0.1);
    expect(
      stepSurvival([step("a", 0, 30)], { ...me, res: { fire: 0 } }),
    ).toEqual({});
  });
});

describe("a find without runes", () => {
  it("is counted with yours, unless it can't take any", () => {
    expect(takesRunes("Sockets: S S \nItem Level: 80")).toBe(true);
    expect(takesRunes("+18% to Cold Resistance (rune)")).toBe(false);
    expect(takesRunes("Item Level: 80\nCorrupted\n")).toBe(false);
  });
});

describe("gem levels", () => {
  const skill = (name: string, level: number) => ({
    name,
    level,
    quality: 0,
    supports: ["a", "b"],
    sets: [1, 2],
  });
  it("puts what helps your damage first and leaves out what is low on purpose", () => {
    const cfg = you();
    cfg.level = cfg.character!.level = 91;
    cfg.character!.skills = [
      skill("Shroud", 9),
      skill("Eclipse", 12),
      skill("Shadow Assault", 17),
    ];
    const raise = (level: (gem: string) => number | undefined) =>
      suggest(cfg, undefined, undefined, { rune: () => undefined, level })
        .filter((s) => s.id.startsWith("gem-"))
        .map((s) => s.id.slice(4));
    expect(raise((g) => (g === "Shadow Assault" ? 0.2 : 0))).toEqual([
      "Shadow Assault",
      "Eclipse",
    ]);
    expect(raise(() => undefined)).toEqual(["Eclipse", "Shadow Assault"]);
    // not one that needs attributes first and then does next to nothing
    Object.assign(cfg.character!.stats, { Dex: 78, Int: 72 });
    cfg.character!.skills[1].level = 18;
    expect(raise((g) => (g === "Shadow Assault" ? 0.2 : 0))).toEqual([
      "Shadow Assault",
    ]);
    expect(raise(() => 0.02)).toEqual([]);
  });
});

describe("the main skill", () => {
  it("isn't one with a cooldown only because it is the first in the list", () => {
    const cfg = you();
    const five = ["a", "b", "c", "d", "e"];
    cfg.character!.skills = [
      { ...skillOf("Bloodstalker"), supports: five },
      { ...skillOf("Blade of Night"), supports: five },
    ];
    cfg.character!.main = ["Bloodstalker"];
    expect(mainSkill(cfg)).toBe("Blade of Night");
    cfg.play = { main: "Bloodstalker", ssf: false, hard: false };
    expect(mainSkill(cfg)).toBe("Bloodstalker");
  });
});
const skillOf = (name: string) => ({
  name,
  level: 18,
  quality: 0,
  sets: [1, 2],
});

describe("a ring for a missing attribute", () => {
  const ring = (slot: string, mods: Array<[string, number]>) => ({
    slot,
    name: slot,
    rarity: "Rare",
    mods: mods.map(([key, value]) => ({
      text: "",
      key,
      els: [],
      value,
      quality: 0.5,
      demand: 0,
    })),
  });
  const withRings = (left: Array<[string, number]>) => {
    const cfg = you();
    cfg.worn.push(
      ring("Gloves", []),
      { ...ring("Amulet", []), rarity: "Unique" },
      ring("Left ring", left),
      ring("Right ring", [["dex", 8]]),
    );
    return suggest(cfg);
  };
  it("offers a ring that brings it, for the worst one you wear", () => {
    const steps = withRings([["life", 27]]);
    const dex = steps.find((s) => s.id === "req-Dex")!;
    // the right ring gives 8 already, so 34 would be asked of the new one
    expect(dex.want).toMatchObject({
      slot: "Left ring",
      must: [{ key: "dex", min: 26 }],
      anyMin: 1,
    });
    expect(dex.why).toContain("Or another ring in place of your left ring.");
    expect(tradeIdOf("dex")).toMatch(/^pseudo\./);
    // one ring, one step
    expect(steps.filter((s) => s.want?.slot === "Left ring")).toHaveLength(1);
  });
  it("not when the old one holds something else up, or a cheap one can't", () => {
    // 12 Intelligence to spare, and the ring gives 20
    const steps = withRings([["int", 20]]);
    expect(steps.find((s) => s.id === "req-Dex")!.want).toBeUndefined();
    const far = you();
    far.character!.stats.ReqDex = 120;
    far.worn.push(ring("Left ring", []));
    expect(suggest(far).find((s) => s.id === "req-Dex")!.want).toBeUndefined();
  });
  it("asks a new piece for the attributes the old one gave, when you lack them", () => {
    const cfg = you();
    cfg.res = { fire: 0, cold: 0, lightning: 0, chaos: 0 };
    // the rest is kept on purpose
    for (const slot of ["Helmet", "Body armour", "Gloves", "Amulet"])
      cfg.worn.push({ slot, name: slot, mods: [], rarity: "Unique" });
    cfg.worn.push(
      ring("Left ring", [["str", 20]]),
      ring("Right ring", [["dex", 8]]),
    );
    const steps = suggest(cfg).filter((s) => s.group === "gear");
    const right = steps.find((s) => s.want?.slot === "Right ring")!;
    expect(right.want!.must).toContainEqual(
      expect.objectContaining({ key: "dex", min: 8 }),
    );
    expect(right.because).toContain(
      "The search asks for the 8 Dexterity your Right ring gives too, because you need it.",
    );
    // 51 Strength to spare: the 20 can go
    const left = steps.find((s) => s.want?.slot === "Left ring");
    expect(left?.want!.must.some((m) => m.key === "str")).toBeFalsy();
  });
});
