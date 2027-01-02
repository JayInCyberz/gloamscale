import path from "node:path";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { openTess } from "../../../main/src/vision/tess";
import {
  agreed,
  readSheet as readWords,
} from "../../../main/src/vision/read-sheet";
import type { SheetWord } from "../../../ipc/types";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { diffBuild, markOf, sameStage } from "@/web/gloam/build-diff";
import { survivalOf } from "@/web/gloam/gains";
import { meOf } from "@/web/gloam/full-damage";
import { styleOf } from "@/web/gloam/style";
import {
  applySheet,
  otherClass,
  readRes,
  readTop,
  readSheet,
  statsNow,
} from "@/web/gloam/char-sheet";
import { titleText } from "@/web/gloam/use-sheet";
import {
  DEFAULT_WEIGHTS,
  defaultGloam as freshGloam,
  GuideBuild,
  SkillInfo,
  TargetTree,
} from "@/web/gloam/config";
import {
  baseClass,
  CLASSES,
  weightsFor,
  weightsFromBuild,
} from "@/web/gloam/kit";
import {
  byCopy,
  canChange,
  CopyFirst,
  findCode,
  linkName,
  linksIn,
  ninjaCharacter,
  PobError,
  rawCodeUrl,
} from "@/web/gloam/pob";
import {
  active,
  addChar,
  charRows,
  classNow,
  editChar,
  fitsMe,
  removeChar,
  switchTo,
  takeBonus,
  titleOf,
  whoIs,
} from "@/web/gloam/profiles";
import { picture } from "./png";

/** a character with a cold and a chaos gap, setup behind it */
const defaultGloam = (): ReturnType<typeof freshGloam> => ({
  ...freshGloam(),
  setup: "done",
  res: { cold: 2, chaos: -15, lightning: null, fire: null },
});

const file = (name: string) =>
  readFileSync(path.join(__dirname, name), "utf8").trim();

describe("characters", () => {
  const shadow = () => {
    const cfg = defaultGloam();
    cfg.level = 72;
    cfg.weights.life = 5;
    cfg.loot = { ...cfg.loot, strict: 2, folder: "D:\\Games" };
    cfg.minSellEx = 3;
    return cfg;
  };
  it("gives a new one its own needs and keeps the old one's", () => {
    const cfg = shadow();
    const id = addChar(cfg, { name: "Bolt", className: "Deadeye", level: 5 });
    expect(cfg.charId).toBe(id);
    expect(cfg.level).toBe(5);
    expect(cfg.res).toEqual({
      cold: null,
      chaos: null,
      lightning: null,
      fire: null,
    });
    expect(classNow(cfg)).toBe("Ranger");
    expect(cfg.weights).toEqual(weightsFor("Ranger"));
    expect(cfg.loot.strict).toBe(null);
    // shared by all of them
    expect(cfg.loot.folder).toBe("D:\\Games");
    expect(cfg.minSellEx).toBe(3);

    cfg.res.cold = 40;
    switchTo(cfg, "main");
    expect(cfg.level).toBe(72);
    expect(cfg.res.cold).toBe(2);
    expect(cfg.weights.life).toBe(5);
    expect(cfg.loot.strict).toBe(2);
    expect(active(cfg).data).toBe(null);
    switchTo(cfg, id);
    expect(cfg.res.cold).toBe(40);
  });
  it("survives being saved and read back", () => {
    const cfg = shadow();
    addChar(cfg, { name: "Bolt", className: "Ranger", level: 5 });
    const back = JSON.parse(JSON.stringify(cfg)) as typeof cfg;
    switchTo(back, "main");
    expect(back.level).toBe(72);
  });
  it("lists them, and never removes the one in use", () => {
    const cfg = shadow();
    const id = addChar(cfg, { name: "Bolt", className: "Ranger", level: 5 });
    expect(
      charRows(cfg).map((r) => [titleOf(r), r.className, r.level, r.now]),
    ).toEqual([
      ["My character", "", 72, false],
      ["Bolt", "Ranger", 5, true],
    ]);
    removeChar(cfg, id);
    expect(cfg.chars).toHaveLength(2);
    removeChar(cfg, "main");
    expect(cfg.chars).toHaveLength(1);
  });
  it("does not take other players in the log for yours", () => {
    const cfg = shadow();
    editChar(cfg, "main", { name: "Nyx", className: "Shadow" });
    addChar(cfg, { name: "Bolt", className: "Ranger", level: 5 });
    cfg.notMine = ["Friend"];
    expect(whoIs(cfg, "Bolt")).toBe("me");
    expect(whoIs(cfg, "Nyx")).toBe("mine");
    expect(whoIs(cfg, "Friend")).toBe("stranger");
    expect(whoIs(cfg, "Someone")).toBe("new");
    expect(fitsMe(cfg, { name: "Friend", className: "Ranger", level: 6 })).toBe(
      false,
    );
  });
  it("follows the level of a nameless one only when it fits", () => {
    const cfg = shadow();
    editChar(cfg, "main", { className: "Shadow" });
    const up = (className: string, level: number) =>
      fitsMe(cfg, { name: "A", className, level });
    expect(up("Assassin", 73)).toBe(true);
    expect(up("Assassin", 40)).toBe(false);
    expect(up("Warrior", 73)).toBe(false);
  });
  it("adds a campaign bonus the log tells of", () => {
    const cfg = shadow();
    takeBonus(cfg, "+10% to [Resistances|Cold Resistance].");
    expect(cfg.res.cold).toBe(12);
    expect(cfg.campaignDone).toEqual(["beira"]);
    takeBonus(cfg, "2 Weapon Set Passive Skill Points");
    expect(cfg.campaignDone).toHaveLength(1);
  });
});

describe("classes", () => {
  it("knows a class by its ascendancy", () => {
    expect(baseClass("Assassin")).toBe("Shadow");
    expect(baseClass("smith of kitava")).toBe("Warrior");
    expect(baseClass("None")).toBe("");
  });
  it("starts every class with a weight for every stat", () => {
    const keys = Object.keys(DEFAULT_WEIGHTS).sort();
    for (const c of CLASSES) {
      expect(Object.keys(weightsFor(c)).sort()).toEqual(keys);
    }
    expect(weightsFor("Shadow")).toEqual(DEFAULT_WEIGHTS);
    expect(weightsFor("Witch")).toMatchObject({ physPct: 0, spellDmg: 4 });
  });
  it("takes priorities from what a build wears", () => {
    const gear = (slot: string, keys: string[], rarity = "Rare") => ({
      slot,
      name: "",
      base: "",
      rarity,
      mods: keys.map((key) => ({ key, value: 1 })),
    });
    const guide = {
      gearSets: [
        {
          title: "",
          unread: [],
          gear: [
            gear("Set I main hand", ["spellDmg", "castSpeed"]),
            gear("Helmet", ["es", "coldRes"]),
            gear("Gloves", ["es"]),
            gear("Boots", ["es", "moveSpeed"]),
            gear("Body armour", ["es"]),
            gear("Belt", ["life"], "Unique"),
          ],
        },
      ],
      gearPick: 0,
    } as unknown as GuideBuild;
    expect(weightsFromBuild(guide)).toMatchObject({
      es: 5,
      spellDmg: 3,
      life: 0,
      coldRes: 3,
      moveSpeed: 3,
    });
    guide.gearSets[0].gear.length = 2;
    expect(weightsFromBuild(guide)).toBe(null);
  });
});

describe("the character panel", () => {
  let tess: Awaited<ReturnType<typeof openTess>>;
  beforeAll(async () => {
    tess = await openTess(path.join(__dirname, "../../../main/ocr"));
  }, 30_000);

  it("reads a whole screen", () => {
    const got = readSheet(readWords(picture("panel-1080.png"), tess, true));
    expect(got).toMatchObject({
      res: { fire: 92, cold: 31, lightning: 81, chaos: -15 },
      unclear: [],
      level: 72,
      className: "Assassin",
    });
  }, 60_000);
  it("looks again when a line was missed", () => {
    const got = readSheet(readWords(picture("panel-900.png"), tess, true));
    expect(got.res).toEqual({ fire: 92, cold: 31, lightning: 81, chaos: -15 });
  }, 60_000);
  it("reads a cut-out", () => {
    const got = readSheet(readWords(picture("panel-cut.png"), tess, false));
    expect(got.res).toEqual({ fire: 90, cold: 2, lightning: 60, chaos: -15 });
  }, 60_000);
  it("reads the box near the top, without scrolling", () => {
    const got = readSheet(readWords(picture("panel-top.png"), tess, true));
    expect(got).toMatchObject({
      res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
      stats: { Life: 1275, EnergyShield: 820, Str: 49, Dex: 223, Int: 111 },
      unclear: [],
      level: 84,
      className: "Assassin",
    });
  }, 60_000);
  it("finds no panel on a list of rewards", () => {
    const got = readSheet(readWords(picture("list-gold.png"), tess, true));
    expect(got.res).toEqual({});
    expect(got.panel).toBe(false);
  }, 60_000);
});

describe("numbers of the panel", () => {
  it("takes the uncapped one, and none when they disagree", () => {
    expect(readRes("75% (Uncapped 92% Max 75%)")).toBe(92);
    expect(readRes("-15% (Uncapped -15% Max 75%)")).toBe(-15);
    expect(readRes("- 15% (Uncapped - 15% Max 75%)")).toBe(-15);
    expect(readRes("31%")).toBe(31);
    // a lost minus, and a % that turned into digits
    expect(readRes("15% (Uncapped -15% Max 75%)")).toBe(-15);
    expect(readRes("296 (Uncapped 2% Max 75%)")).toBe(2);
    expect(readRes("-1596 (Uncapped -15% Max 7596)")).toBe(-15);
    // a speck that passed for a minus, a wrong digit, a lost number
    expect(readRes("-15% (Uncapped 15% Max 75%)")).toBe(null);
    expect(readRes("31% (Uncapped 37% Max 75%)")).toBe(null);
    expect(readRes("75% (Uncapped 52% Max 75%)")).toBe(null);
    expect(readRes("75% (Uncapped Max 75%)")).toBe(null);
    expect(readRes("Uncapped")).toBe(null);
  });
  it("reads the short rows at the top", () => {
    const n = (text: string) => readTop(text)?.n;
    expect(readTop("CoLp 41% (41%)")).toEqual({ el: "cold", n: 41 });
    expect(n("FIRE 75% (92%)")).toBe(92);
    expect(n("CHAOS 60% (-60%)")).toBe(-60);
    expect(n("CHAOS 29 (2%)")).toBe(2);
    // a wrong digit, a lost number, a dash in one place only
    expect(n("FIRE 38% (88%)")).toBe(null);
    expect(n("FIRE 38%")).toBe(null);
    expect(n("FIRE -38% (38%)")).toBe(null);
    expect(readTop("Cold Resistance 31% (Uncapped 31% Max 75%)")).toBe(null);
  });
  it("leaves out a number that was read in two ways", () => {
    const got = readSheet({
      words: [],
      rows: ["FIRE 38% (38%)", "FIRE 33% (33%)", "CHAOS 16% (16%)"],
    });
    expect(got.res).toEqual({ chaos: 16 });
    expect(got.unclear).toEqual(["fire"]);
  });
  it("takes the attributes only when all three are clear", () => {
    const read = (int: string) =>
      readSheet({
        words: [],
        rows: [
          "Strength 49",
          "Strength 49",
          "Dexterity 223",
          "Dexterity 223",
        ].concat(["Intelligence 111", `Intelligence ${int}`]),
      });
    expect(read("111").stats).toEqual({ Str: 49, Dex: 223, Int: 111 });
    expect(read("11").stats).toEqual({});
    expect(read("").stats).toEqual({});
    const cfg = defaultGloam();
    const { changes } = applySheet(cfg, read("111"));
    expect(changes.map((c) => c.to)).toEqual([49, 223, 111]);
    // three more numbers don't go on the tag the first time
    const life = { what: "life", from: 1, to: 2 };
    expect(titleText([life, ...changes])).toBe("life 1 to 2");
    expect(titleText([{ what: "Dexterity", from: 220, to: 223 }])).toBe(
      "Dexterity 220 to 223",
    );
  });
  const row = (text: string, y: number) =>
    text.split(" ").map((t, i) => ({
      text: t,
      x0: i * 90,
      x1: i * 90 + 80,
      y0: y,
      y1: y + 20,
    }));
  const sheet = (words: SheetWord[]) => readSheet({ words, rows: [] });
  it("leaves out what is not the character's own", () => {
    const got = sheet([
      ...row("Maximum Fire Resistance 80%", 0),
      ...row("Cold Resistance 7S% (Uncapped 92% Max", 40),
      ...row("Monster Level 45", 80),
      ...row("Maximum Life 1,234", 120),
    ]);
    expect(got.res).toEqual({});
    expect(got.level).toBe(null);
    expect(got.stats).toEqual({ Life: 1234 });
  });
  it("says what changed and leaves the rest", () => {
    const cfg = defaultGloam();
    const read = sheet([
      ...row("Assassin Level 73", 0),
      ...row("Cold Resistance 31% (Uncapped 31% Max 75%)", 40),
      ...row("Chaos Resistance -15% (Uncapped -15% Max 75%)", 80),
    ]);
    cfg.level = 72;
    const { changes, before } = applySheet(cfg, read);
    expect(changes).toEqual([
      { what: "cold", from: 2, to: 31 },
      { what: "level", from: 72, to: 73 },
    ]);
    expect(before.res.cold).toBe(2);
    expect(cfg.res).toEqual({
      cold: 31,
      chaos: -15,
      lightning: null,
      fire: null,
    });
    expect(otherClass(read, "Shadow")).toBe(false);
    expect(otherClass(read, "Ranger")).toBe(true);
    expect(otherClass(read, "")).toBe(false);
  });
  it("takes mana and Spirit where both readings say the same", () => {
    const rows = ["Mana 815", "Mana 815", "Spirit 152", "Spirit 157"];
    const top = ["LEVEL 84 ASSASSIN", "FIRE 38% (38%)", "FIRE 38% (38%)"];
    const got = readSheet({ words: [], rows: [...top, ...rows] });
    expect(got.stats).toEqual({ Mana: 815 });
    // looked at again, most of five decide
    expect(agreed(["Ny", "820", "820", "82", "820"])).toBe("820");
    expect(agreed(["Ny", "820", "820", "82", ""])).toBeUndefined();
    expect(agreed(["Ny", "", "Ny", "Ny", ""])).toBeUndefined();
  });
  it("keeps life and energy shield when no character was read in", () => {
    const cfg = defaultGloam();
    const read = sheet([
      ...row("Assassin Level 84", 0),
      ...row("Maximum Life 1,275", 40),
      ...row("Maximum Energy Shield 820", 80),
      ...row("Cold Resistance 41% (Uncapped 41% Max 75%)", 120),
    ]);
    const { before } = applySheet(cfg, read);
    expect(before.stats).toEqual({});
    expect(statsNow(cfg)).toEqual({ Life: 1275, EnergyShield: 820 });
    // it goes with the character it belongs to
    cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    const life = survivalOf(meOf(cfg), { res: {}, life: 100 });
    expect(life).toBeGreaterThan(0.02);
    addChar(cfg, { name: "Two", className: "Monk", level: 5 });
    expect(statsNow(cfg)).toEqual({});
    switchTo(cfg, "main");
    expect(statsNow(cfg).Life).toBe(1275);
    // a class that evades still does, whatever the panel left out
    expect(styleOf(cfg).evades).toBe(true);
    expect(styleOf(cfg).ci).toBe(false);
  });
});

describe("links", () => {
  const profile =
    "https://poe.ninja/poe2/profile/Name-1234/conquerorsofwraeclast/character/My%20Char";
  it("reads a character on poe.ninja, from either page", () => {
    const me = {
      account: "Name-1234",
      league: "conquerorsofwraeclast",
      name: "My Char",
    };
    expect(ninjaCharacter(profile)).toEqual(me);
    expect(
      ninjaCharacter(
        "https://poe.ninja/poe2/builds/conquerorsofwraeclast/character/Name-1234/My%20Char?i=1#x",
      ),
    ).toEqual(me);
    expect(linkName(profile)).toBe("My Char");
    // never fetched: its rules close them to apps
    for (const closed of [profile, "https://poe.ninja/poe2/pob/abc1"]) {
      expect(byCopy(closed)).toBe(true);
      expect(rawCodeUrl(closed)).toBe(null);
    }
    for (const bad of [
      "https://poe.ninja.evil/poe2/profile/a/b/character/c",
      "https://poe.ninja/poe2/profile/a/%2e%2e/character/c",
      "https://poe.ninja/poe2/profile/a/b/character/c%2Fd",
      "https://poe.ninja/poe2/profile/a/b/character/%",
      "https://poe.ninja/poe1/profile/a/b/character/c",
    ]) {
      expect(ninjaCharacter(bad), bad).toBe(null);
      expect(rawCodeUrl(bad), bad).toBe(null);
      expect(byCopy(bad), bad).toBe(false);
    }
  });
  it("knows which links can change", () => {
    expect(canChange(profile)).toBe(true);
    expect(canChange("https://www.poebuilds.cc/poe2/build/X1KK")).toBe(true);
    expect(canChange("https://pobb.in/abc")).toBe(false);
    expect(canChange("https://maxroll.gg/poe2/pob/abc")).toBe(false);
  });
  const html = `<a href="https://poe.ninja/poe2/builds/x/character/a-1/B#i=1">
    <a href="https://pobb.in/1Ud7?x=1&amp;y">{"u":"https:\\/\\/pobb.in\\/zz9"}
    <a href="https://maxroll.gg/poe2/planner/1h3k">`;
  it("finds the builds on a guide page, shared codes first", () => {
    expect(linksIn(html)).toEqual([
      "https://pobb.in/1Ud7",
      "https://pobb.in/zz9",
      "https://poe.ninja/poe2/builds/x/character/a-1/B",
    ]);
  });
  it("opens the page, then the code on it", async () => {
    const code = file("pob-import.txt");
    const asked: string[] = [];
    const get = async (url: string) => {
      asked.push(url);
      return new Response(url.includes("poebuilds") ? html : code);
    };
    const got = await findCode(" https://poebuilds.cc/poe2/build/X ", get);
    expect(asked).toEqual([
      "www.poebuilds.cc/poe2/build/X",
      "pobb.in/pob/1Ud7",
    ]);
    expect(got.code).toBe(code);
    expect(got.others).toHaveLength(2);
  });
  it("asks you to copy a build on poe.ninja, and fetches nothing there", async () => {
    const asked: string[] = [];
    const get = async (url: string) => {
      asked.push(url);
      return new Response(`<a href="${profile}">`);
    };
    await expect(findCode(profile, get)).rejects.toMatchObject({
      link: profile,
    });
    expect(asked).toEqual([]);
    // also when a guide page leads there
    const page = findCode("https://poebuilds.cc/poe2/build/X", get);
    await expect(page).rejects.toBeInstanceOf(CopyFirst);
    expect(asked).toEqual(["www.poebuilds.cc/poe2/build/X"]);
  });
  it("says what to do when it can't", async () => {
    const none = async () => new Response("", { status: 404 });
    await expect(findCode("https://poebuilds.cc/poe2/x", none)).rejects.toThrow(
      PobError,
    );
    await expect(findCode("https://example.com", none)).rejects.toThrow(
      PobError,
    );
  });
});

describe("a followed build that changes", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const skill = (name: string, supports: string[]): SkillInfo => ({
    name,
    level: 10,
    quality: 0,
    supports,
    sets: [1],
  });
  const state = (
    skills: SkillInfo[],
    helmet: { name: string; base: string; rarity: string; keys: string[] },
    nodes: number[],
  ) => {
    const guide: GuideBuild = {
      name: "x",
      importedAt: Math.random(),
      className: "Shadow",
      ascendancy: "Assassin",
      skillSets: [
        { title: "Early", skills: [], main: [] },
        { title: "Maps", skills, main: [] },
      ],
      skillPick: 1,
      gearSets: [
        {
          title: "Maps",
          unread: [],
          gear: [
            {
              slot: "Helmet",
              ...helmet,
              mods: helmet.keys.map((key) => ({ key, value: 1 })),
            },
          ],
        },
      ],
      gearPick: 0,
      done: [],
    };
    const tree: TargetTree = {
      name: "x",
      importedAt: 0,
      pick: 0,
      specs: [
        {
          title: "Maps",
          version: "1_0",
          classId: 4,
          ascendancy: "",
          nodes,
          sets: {},
          attrs: {},
        },
      ],
    };
    return { guide, tree };
  };
  const hat = { name: "Hat", base: "Hood", rarity: "Rare", keys: ["life"] };
  const old = state([skill("A", ["x", "y"]), skill("B", [])], hat, [1, 2]);

  it("is the same whenever it was read", () => {
    const again = state([skill("A", ["x", "y"]), skill("B", [])], hat, [1, 2]);
    expect(markOf(again)).toBe(markOf(old));
    expect(diffBuild(old, again, () => null)).toEqual([]);
  });
  it("tells what is new, dropped and moved", () => {
    const now = state(
      [skill("A", ["x", "z"]), skill("C", [])],
      { ...hat, keys: ["life", "chaosRes"] },
      [2, 3, 4],
    );
    expect(markOf(now)).not.toBe(markOf(old));
    expect(diffBuild(old, now, (n) => (n === 3 ? "Big One" : null))).toEqual([
      "New skills: C",
      "Dropped skills: B",
      "A: adds z; drops y",
      "New helmet with chaos res",
      "Passives: 2 new, Big One; 1 dropped",
    ]);
    const unique = state([], { ...hat, name: "Crown", rarity: "Unique" }, []);
    expect(diffBuild(old, unique, () => null)).toContain(
      "Helmet: Crown instead of Hood",
    );
  });
  it("keeps the stage you follow", () => {
    const sets = [{ title: "Maps" }, { title: "Early" }];
    expect(sameStage(sets, "Early", 0)).toBe(1);
    expect(sameStage(sets, "Gone", 7)).toBe(1);
  });
});

describe("guided setup", () => {
  it("comes first on Home until it is done, and knows no resistances", () => {
    const cfg = freshGloam();
    expect(cfg.setup).toBe("new");
    expect(Object.values(cfg.res)).toEqual([null, null, null, null]);
  });
  it("gives another class its priorities, but never over your own", () => {
    const cfg = freshGloam();
    editChar(cfg, cfg.charId, { className: "Witch" });
    expect(cfg.weights).toEqual(weightsFor("Witch"));
    editChar(cfg, cfg.charId, { className: "Ranger" });
    expect(cfg.weights).toEqual(weightsFor("Ranger"));
    cfg.weights.life = 5;
    editChar(cfg, cfg.charId, { className: "Monk" });
    expect(cfg.weights.life).toBe(5);
    expect(cfg.weights.physPct).toBe(weightsFor("Ranger").physPct);
  });
});
