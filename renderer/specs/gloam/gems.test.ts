import { readFileSync } from "fs";
import { deflateSync, inflateSync } from "zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { defaultGloam, GloamConfig, SkillInfo } from "@/web/gloam/config";
import {
  emptySupports,
  gemBuys,
  gemNeeds,
  jewelKinds,
  jewelSockets,
  judgeJewel,
  textOf,
  worthHaving,
} from "@/web/gloam/gems";
import { readCharacter } from "@/web/gloam/pob";
import {
  gemAsks,
  gemAttrs,
  gemReach,
  levelToBuy,
  suggest,
} from "@/web/gloam/suggest";
import { openTree, socketsOf } from "@/web/gloam/tree";
import { jewelRequest } from "@/web/gloam/use-gems";

const skill = (
  name: string,
  level: number,
  supports: string[] = [],
): SkillInfo => ({ name, level, quality: 0, supports, sets: [1, 2] });
const who = (skills: SkillInfo[], level = 60): GloamConfig => {
  const cfg = defaultGloam();
  cfg.level = level;
  cfg.budgetEx = 30;
  cfg.character = {
    importedAt: 1,
    level,
    className: "Shadow",
    ascendancy: "Assassin",
    stats: {},
    skills,
    unread: [],
  };
  return cfg;
};
/** each level costs twice the one before; supports 2 ex a level */
const price = (name: string) => {
  const n = Number(/Level (\d+)/.exec(name)?.[1]);
  if (/Support/.test(name)) return n * 2;
  if (/Skill/.test(name)) return 2 ** (n - 8);
  return /Lesser/.test(name) ? 1 : /Greater/.test(name) ? 20 : 400;
};

describe("the level a gem asks for", () => {
  it("goes by the gem's level, for skills that come from a gem", () => {
    expect(gemNeeds("Shadow Assault", 20)).toBe(90);
    expect(gemNeeds("Shadow Assault", 13)).toBe(52);
    expect(gemNeeds("Shadow Assault", 1)).toBe(0);
    expect(gemNeeds("Explosive Shot", 16)).toBe(66);
    // from the ascendancy, not a gem
    expect(gemNeeds("Navira's Oasis", 20)).toBe(0);
  });
});

describe("which gem level to buy", () => {
  it("takes the highest one the budget covers", () => {
    // level 60 can use 14, which costs 64; 12 costs 16
    expect(levelToBuy(9, 60, 30, price)).toEqual({ n: 12, ex: 16, can: 14 });
  });
  it("names the highest when no price is known, the cheapest when all are too dear", () => {
    expect(levelToBuy(9, 60, 30, () => null)).toMatchObject({ n: 14 });
    expect(levelToBuy(9, 60, 1, price)).toEqual({ n: 10, ex: 4, can: 14 });
  });
  it("asks for nothing once it is as high as it goes", () => {
    expect(levelToBuy(14, 60, 30, price)).toBeNull();
  });
  it("names all skills without supports in one step, what hits first", () => {
    const steps = suggest(
      who([skill("Berserk", 14), skill("Trinity", 14), skill("Volcano", 14)]),
    );
    const step = steps.filter((s) => s.id.startsWith("support-"));
    expect(step.map((s) => s.title)).toEqual([
      "Add supports to Volcano, Berserk and Trinity",
    ]);
    expect(step[0].why).toMatch(/Start with Volcano, because it hits/);
  });
  it("asks for Conceal on a stealth skill only when Eclipse runs on it", () => {
    const step = (...others: string[]) =>
      suggest(
        who(
          [
            skill("Shroud", 9, ["a", "b"]),
            ...others.map((n) => skill(n, 13, ["a", "b"])),
          ],
          60,
        ),
      ).find((s) => s.id === "conceal")?.title;
    expect(step("Eclipse")).toBe("Put Conceal on Shroud");
    expect(step("Ice Nova")).toBeUndefined();
  });
  it("puts what helps most for its price first among the steps", () => {
    const cfg = who(
      [
        skill("Shadow Assault", 8, ["a", "b"]),
        skill("Ethereal Knives", 12, ["a", "b"]),
        skill("Blade of Night", 9),
      ],
      60,
    );
    const steps = suggest(cfg, price, undefined, {
      rune: () => undefined,
      level: (gem) => (gem === "Ethereal Knives" ? 0.3 : 0.02),
    }).filter((s) => s.group === "skill");
    expect(steps.map((s) => s.title)).toEqual([
      "Raise Shadow Assault to level 12",
      "Raise Blade of Night to level 12",
      "Add a support to Blade of Night",
      // level 13 already costs more than the budget
      "Raise Ethereal Knives to level 13",
    ]);
    expect(steps[0].why).toMatch(/level 14, but that one costs more/);
    expect(steps[3].why).toMatch(/more than your budget, so it can wait/);
  });
});

describe("what a gem level asks of your attributes", () => {
  it("works it out as Path of Building does", () => {
    expect(gemAttrs("Whirling Blades", 17)).toEqual({
      str: 0,
      dex: 70,
      int: 70,
    });
    expect(gemAttrs("Whirling Blades", 20)).toEqual({
      str: 0,
      dex: 86,
      int: 86,
    });
    // low levels ask for nothing below 8
    expect(gemAttrs("Whirling Blades", 1)).toEqual({ str: 0, dex: 0, int: 0 });
  });
  it("says what you lack before you raise it", () => {
    const stats = { Str: 56, Dex: 72, Int: 33 };
    expect(gemAsks("Whirling Blades", 17, stats)).toBe(
      "At level 17 it needs 70 Dexterity and 70 Intelligence, and you have 33, so 37 more Intelligence first.",
    );
    expect(gemAsks("Whirling Blades", 5, stats)).toMatch(/which you have/);
    expect(gemAsks("Whirling Blades", 17, {})).toBe(
      "At level 17 it needs 70 Dexterity and 70 Intelligence.",
    );
  });
  it("names no level that your attributes don't carry", () => {
    const stats = { Str: 56, Dex: 72, Int: 33 };
    const reach = gemReach("Whirling Blades", 17, stats);
    expect(gemAttrs("Whirling Blades", reach).int).toBeLessThanOrEqual(33);
    expect(gemAttrs("Whirling Blades", reach + 1).int).toBeGreaterThan(33);
    expect(gemReach("Whirling Blades", 17, {})).toBe(17);
    const buy = (now: number) =>
      levelToBuy(now, 74, 9999, price, "Whirling Blades", stats);
    expect(buy(2)).toMatchObject({ n: reach, can: reach, held: 17 });
    // already past what they carry: the attributes come first
    expect(buy(reach)).toMatchObject({ n: 17, can: 17 });
    const cfg = who([skill("Whirling Blades", 2, ["a", "b"])], 74);
    cfg.character!.stats = stats;
    const step = suggest(cfg).find((s) => s.id === "gem-Whirling Blades")!;
    expect(step.title).toBe(`Raise Whirling Blades to level ${reach}`);
    expect(step.why).toMatch(/Any higher .* 37 more Intelligence first/);
  });
  it("puts it in the step that raises the gem", () => {
    const cfg = who([skill("Whirling Blades", 9, ["a", "b"])], 74);
    cfg.character!.stats = { Str: 56, Dex: 72, Int: 33 };
    const step = suggest(cfg).find((s) => s.id === "gem-Whirling Blades")!;
    expect(step.why).toMatch(/so \d+ more Intelligence first\.$/);
  });
});

describe("what to buy next, by real damage", () => {
  const cfg = who([
    skill("Shadow Assault", 12, ["Rapid Attacks I", "Close Combat II"]),
    skill("Shroud", 14, ["Conceal", "Retreat I"]),
  ]);
  const best = [
    { name: "Garukhan's Resolve", more: 0.5, lineage: true },
    { name: "Bleed III", more: 0.45 },
    { name: "Heavy Swing", more: 0.35 },
    { name: "Rapid Attacks II", more: 0.04 },
  ];
  const buys = gemBuys(cfg, price, {
    part: () => undefined,
    least: () => undefined,
    best: (name) => (name === "Shadow Assault" ? best : undefined),
    adds: (name, { on, off, level }) =>
      name !== "Shadow Assault"
        ? undefined
        : level
          ? { more: 0.123 }
          : on === "Rapid Attacks II" && off === "Rapid Attacks I"
            ? { more: 0.04 }
            : { more: -0.1 },
  });
  const at = (id: string) => buys.find((b) => b.id === id);
  it("says what a level and a support add", () => {
    expect(at("level-Shadow Assault")!.what).toMatch(
      /^12% more damage from it/,
    );
    expect(at("support-Shadow Assault-Rapid Attacks II")!.what).toMatch(
      /^4% more damage\. /,
    );
  });
  it("adds the best you can cut, not what is one of a kind or can't be cut", () => {
    expect(at("support-Shadow Assault-Heavy Swing")!.what).toMatch(
      /^35% more damage\./,
    );
    expect(at("support-Shadow Assault-Bleed III")).toBeUndefined();
    expect(at("support-Shadow Assault-Garukhan's Resolve")).toBeUndefined();
  });
  it("drops a written tip that would cost you damage", () => {
    expect(at("support-Shadow Assault-Concentrated Area")).toBeUndefined();
  });
  it("says what to try once five supports are in and one does nothing", () => {
    const five = ["Rapid Attacks II", "Close Combat II", "Embitter", "A", "B"];
    const buysFor = (more: number) =>
      gemBuys(who([skill("Shadow Assault", 20, five)]), price, {
        part: () => 1,
        least: () => ({ name: "Embitter", more }),
        best: () => best,
        adds: (_, { on, off }) => ({
          more: on === "Heavy Swing" && off === "Embitter" ? 0.4 : 0,
        }),
      }).filter((b) => b.id.startsWith("swap"));
    expect(buysFor(-0.1).map((b) => b.title)).toEqual([
      "Try Heavy Swing on Shadow Assault, in place of Embitter",
    ]);
    expect(buysFor(0.1)).toEqual([]);
    // its worth hangs on empowered hits, so nothing here can be judged
    five[3] = "Rakiata's Flow";
    expect(buysFor(-0.1)).toEqual([]);
  });
  it("puts a level of a skill that hardly hits behind the others", () => {
    const five = ["a", "b", "c", "d", "e"];
    const list = (part: number) =>
      gemBuys(
        who([
          skill("Shadow Assault", 12, five),
          skill("Whirling Blades", 12, five),
        ]),
        price,
        {
          part: (n) => (n === "Whirling Blades" ? part : 1),
          least: () => undefined,
          best: () => [],
          adds: (n, { level }) => ({
            more: level ? (n === "Whirling Blades" ? 0.28 : 0.05) : 0,
          }),
        },
      )
        .filter((b) => b.id.startsWith("level"))
        .map((b) => b.gem);
    expect(list(1)[0]).toBe("Whirling Blades");
    expect(list(0.05)[0]).toBe("Shadow Assault");
  });
  it("keeps the lowest tier of those that do the same", () => {
    const list = [
      { name: "Close Combat I", more: 0.2 },
      { name: "Close Combat II", more: 0.2 },
      { name: "Heft", more: 0.001 },
    ];
    expect(worthHaving(list).map((x) => x.name)).toEqual(["Close Combat I"]);
  });
});

describe("what to buy next", () => {
  const cfg = who([
    skill("Blade of Night", 9, ["Rapid Attacks I"]),
    skill("Shadow Assault", 12, ["Rapid Attacks II", "Close Combat II"]),
    skill("Shroud", 3, ["Conceal", "Retreat I"]),
    skill("Eclipse", 13, ["Rapid Casting II", "Glorious Carnage", "Reprieve"]),
  ]);
  const buys = gemBuys(cfg, price);
  const at = (id: string) => buys.find((b) => b.id === id);
  it("puts supports for the clearing skill high and prices them", () => {
    expect(at("support-Blade of Night-Close Combat II")).toMatchObject({
      buy: "Uncut Support Gem (Level 5)",
      ex: 10,
    });
  });
  it("sees a lower tier as one to replace", () => {
    expect(at("support-Blade of Night-Rapid Attacks II")!.title).toBe(
      "Rapid Attacks II on Blade of Night, in place of Rapid Attacks I",
    );
  });
  it("names the orb when the two first sockets are full", () => {
    const orbs = buys
      .filter((b) => b.socketOn === "Shadow Assault")
      .map((b) => b.orb!.name);
    // the cheaper orb belongs to the one to buy first
    expect(orbs).toEqual(["Lesser Jeweller's Orb", "Greater Jeweller's Orb"]);
  });
  it("leaves Shroud low and what you have alone", () => {
    expect(at("level-Shroud")).toBeUndefined();
    expect(at("support-Eclipse-Reprieve")).toBeUndefined();
  });
  it("still names a level that is too dear, at the end", () => {
    expect(at("level-Shadow Assault")).toMatchObject({ ex: 32, dear: true });
  });
  it("moves what is over budget to the end", () => {
    const first = buys.findIndex((b) => b.dear);
    expect(first).toBeGreaterThan(0);
    expect(buys.slice(first).every((b) => b.dear)).toBe(true);
  });
  it("points at skills with an empty first socket", () => {
    expect(emptySupports(cfg).map((s) => s.name)).toEqual(["Blade of Night"]);
  });
  it("asks for Eclipse first once your level allows it", () => {
    const no = who([skill("Blade of Night", 13)]);
    expect(gemBuys(no, () => 5)[0].id).toBe("get-Eclipse");
    const young = who([skill("Blade of Night", 9)], 40);
    expect(gemBuys(young, () => 5).map((b) => b.id)).not.toContain(
      "get-Eclipse",
    );
    // Ancestral Crescendo only pays with Eclipse
    const sa = who([skill("Shadow Assault", 9)], 40);
    expect(gemBuys(sa, () => 5).some((b) => /Ancestral/.test(b.title))).toBe(
      false,
    );
  });
  it("goes by the game's own supports for a build nobody wrote up", () => {
    const other = who([skill("Fireball", 5)]);
    other.character!.className = "Witch";
    other.character!.ascendancy = "Infernalist";
    const ids = gemBuys(other, price).map((b) => b.id);
    expect(ids).toContain("level-Fireball");
    const rest = ids.filter((i) => i !== "level-Fireball");
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.every((i) => i.startsWith("support-Fireball-"))).toBe(true);
  });
  it("takes supports from the build you follow", () => {
    const c = who([skill("Blade of Night", 14, ["Close Combat II"])]);
    c.guide = {
      skillSets: [
        {
          title: "Default",
          skills: [skill("Blade of Night", 20, ["Close Combat II", "Impale"])],
          main: ["Blade of Night"],
        },
      ],
      skillPick: 0,
      gearSets: [],
      gearPick: 0,
    } as unknown as GloamConfig["guide"];
    expect(
      gemBuys(c, price)
        .map((b) => b.id)
        .filter((i) => /^support/.test(i)),
    ).toEqual(["support-Blade of Night-Impale"]);
    // and says what one of them takes in Spirit, past the tier that is there
    const dance = (on: string) => skill("Ghost Dance", 9, [on]);
    c.character!.skills = [dance("Direstrike I")];
    c.guide!.skillSets[0].skills = [dance("Direstrike II")];
    const buy = gemBuys(c, price).find((b) => b.gem === "Direstrike II");
    expect(buy?.what).toContain("It takes 20 more Spirit.");
  });
});

describe("jewels", () => {
  it("counts the rolls that help, old ones too", () => {
    const j = judgeJewel([
      "4% increased Attack Speed",
      "10% increased Damage with Daggers",
      "11% increased Critical Hit Chance with Daggers",
      "12% increased Totem Life",
    ]);
    expect(j.helps).toEqual(["speed", "dagger", "critChance"]);
    expect(j.lines).toBe(4);
    expect(j.score).toBeGreaterThan(25);
  });
  it("counts empty sockets and finds the weakest jewel", () => {
    const cfg = who([]);
    cfg.character!.jewels = [
      {
        node: 1,
        name: "Good",
        base: "Emerald",
        rarity: "RARE",
        lines: ["4% increased Attack Speed"],
      },
      {
        node: 2,
        name: "Bad",
        base: "Ruby",
        rarity: "MAGIC",
        lines: ["12% increased Totem Life"],
      },
      { node: 3, name: "Odd", base: "Ruby", rarity: "UNIQUE", lines: ["?"] },
    ];
    const s = jewelSockets(cfg, [1, 2, 3, 4]);
    expect(s).toMatchObject({ held: 4, empty: 1, weakest: { name: "Bad" } });
    expect(s.worn[2].judged).toBeNull();
    delete cfg.character!.jewels;
    expect(jewelSockets(cfg, [1]).empty).toBeNull();
  });
});

describe("with the real data", () => {
  beforeAll(() => setupTests());
  it("searches one kind of jewel for rolls that exist", () => {
    const cfg = who([]);
    const body = jewelRequest(jewelKinds(cfg)[0], cfg, 3, "securable");
    expect(body.query.type).toBe("Emerald");
    expect(body.query.stats).toHaveLength(1);
    expect(body.query.stats[0]).toMatchObject({
      type: "count",
      value: { min: 3 },
    });
    expect(JSON.stringify(body.query.filters)).toContain('"option":"jewel"');
    expect(JSON.stringify(body.query.filters)).toContain('"max":30');
  });
  it("asks for cold penetration when your damage is cold", () => {
    const cfg = who([]);
    const sapphire = (cold: boolean) =>
      jewelKinds(cfg, cold).find((k) => k.base === "Sapphire")!;
    expect(sapphire(true).before[0]).toBe("coldPen");
    expect(sapphire(false).before).not.toContain("coldPen");
    const body = jewelRequest(sapphire(true), cfg, 2, "securable");
    expect(JSON.stringify(body.query.stats)).toContain("stat_3417711605");
  });
  it("reads jewels out of a code and finds the tree's sockets", async () => {
    const tree = openTree(
      JSON.parse(readFileSync("public/data/gloam/passive-tree.json", "utf8")),
    );
    const code = readFileSync("specs/gloam/pob-import.txt", "utf8").trim();
    const socket = [...tree.nodes.values()].find((n) => n.kind === "j")!.id;
    let xml = inflateSync(Buffer.from(code, "base64url")).toString();
    xml = xml
      .replace(
        "</Items>",
        `<Item id="9001">
Rarity: RARE
Doom Glint
Emerald
Item Level: 70
Implicits: 0
3% increased Attack Speed
10% increased Attack Damage
</Item></Items>`,
      )
      .replace(/<Sockets\s*\/>|<Sockets>[\s\S]*?<\/Sockets>/, "")
      .replace(
        /(<Spec [^>]*nodes=")([^"]*"[^>]*>)/,
        `$1${socket},$2<Sockets><Socket nodeId="${socket}" itemId="9001"/><Socket nodeId="5" itemId="0"/></Sockets>`,
      );
    const read = await readCharacter(deflateSync(xml).toString("base64url"));
    expect(read.info.jewels).toEqual([
      {
        node: socket,
        name: "Doom Glint",
        base: "Emerald",
        rarity: "RARE",
        lines: ["3% increased Attack Speed", "10% increased Attack Damage"],
      },
    ]);
    const { held, near } = socketsOf(tree, read.tree!);
    expect(held).toContain(socket);
    expect(near.length).toBe(2);
    expect(near[0].points).toBeGreaterThan(0);
  });
});

describe("what a support gem does", () => {
  it("is known for every support gem in the game's list", () => {
    const gems = readFileSync("public/data/en/items.ndjson", "utf8")
      .split("\n")
      .filter((l) => l.includes('"Support Skill Gem"'))
      .map((l) => JSON.parse(l).refName as string);
    expect(gems.length).toBeGreaterThan(600);
    expect(gems.filter((n) => !textOf(n))).toEqual([]);
  });
});
