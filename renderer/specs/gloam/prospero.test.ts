import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { evaluateFit } from "@/web/gloam/build";
import { type CharacterInfo, defaultGloam } from "@/web/gloam/config";
import {
  cannotWear,
  coinCall,
  coinMods,
  feeding,
  isCoin,
  setCoinMods,
} from "@/web/gloam/prospero";
import { linesOf } from "@/web/gloam/line-gains";
import { modRows } from "@/web/gloam/sheet";
import { suggest } from "@/web/gloam/suggest";
import { setupTests } from "../vitest.setup";

const TEXT = `Item Class: Prospero's Coins
Rarity: Magic
Prospero's Coin - Reaper
--------
Item Level: 80
--------
{ Prefix Modifier }
Gain 7(5-8)% of Damage as Extra Lightning Damage
{ Suffix Modifier "Reaper" }
Consume all Power Charges when you enter Stealth to gain equivalent Reaper's Touch
--------
Corrupted
`;
const who = (more: Partial<CharacterInfo> = {}): CharacterInfo => ({
  importedAt: 0,
  level: 80,
  className: "Shadow",
  ascendancy: "Assassin",
  stats: {},
  skills: [],
  unread: [],
  ...more,
});
const tree = (nodes: number[]) => ({
  at: 0,
  spec: {
    title: "",
    version: "1_0",
    classId: 4,
    ascendancy: "Shadow1",
    nodes,
    sets: {},
    attrs: {},
  },
});

describe("Prospero's Coins", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
    setCoinMods(
      JSON.parse(
        readFileSync(
          join(__dirname, "../../public/data/gloam/coins.json"),
          "utf-8",
        ),
      ),
    );
  });
  it("reads a copied one", () => {
    const item = parseClipboard(TEXT)._unsafeUnwrap();
    expect(isCoin(item)).toBe(true);
    expect(linesOf(item.rawText)).toEqual([
      "Gain 7% of Damage as Extra Lightning Damage",
      "Consume all Power Charges when you enter Stealth to gain equivalent Reaper's Touch",
    ]);
    // buyers of gear have no say in it
    const cfg = defaultGloam();
    const rows = modRows(item, cfg, evaluateFit(item, cfg));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.sell == null)).toBe(true);
  });
  it("knows who can wear it", () => {
    const cfg = defaultGloam();
    expect(cannotWear(cfg)).toBe("");
    cfg.character = who({ ascendancy: "Infiltrator" });
    expect(cannotWear(cfg)).toMatch(/Only an Assassin/);
    cfg.character = who();
    cfg.myTree = tree([1, 2]);
    expect(coinCall(cfg, ["x"])).toMatchObject({
      label: "Not for you now",
      why: expect.stringContaining("Prospero's Blade"),
    });
    cfg.myTree = tree([1, 1053]);
    expect(cannotWear(cfg)).toBe("");
  });
  it("never says to throw one away before it was tried on you", () => {
    const cfg = defaultGloam();
    cfg.character = who();
    expect(coinCall(cfg, ["+1 to Shade Limit"])).toMatchObject({
      label: "",
      why: expect.stringContaining("Read in your character"),
    });
    expect(coinCall(cfg, []).why).toBe("Identify it first.");
  });
  it("has the newest roll of each mod, and names those a skill runs on", () => {
    const all = coinMods.value.flatMap((m) => m.lines);
    expect(all).toContain("(18-28)% increased Critical Damage Bonus");
    expect(all).not.toContain("(12-20)% increased Critical Damage Bonus");
    expect(feeding([])).toEqual([]);
    const eclipse = {
      name: "Eclipse",
      level: 1,
      quality: 0,
      supports: [],
      sets: [1],
    };
    const feeds = feeding([eclipse]);
    expect(feeds.map((f) => f.lines[0])).toContain("+1 to Shade Limit");
    expect(feeds.length).toBeLessThan(10);
    expect(feeds.some((f) => /Banner/.test(f.lines[0]))).toBe(false);
    expect(all).toContain(
      "+1 to Level of all Skills with a Dexterity requirement",
    );
  });
});

describe("empty coin slots", () => {
  it("are named under What to fix once the point is taken", () => {
    const step = (coins: string[][] | undefined, nodes: number[]) => {
      const cfg = defaultGloam();
      cfg.character = who({ ascendancy: "Assassin", coins });
      cfg.myTree = tree(nodes);
      return suggest(cfg).find((s) => s.id === "coins")?.title;
    };
    expect(step([], [1053])).toContain("two empty slots");
    expect(step([["x"]], [1053])).toContain("second");
    expect(step([["x"], ["y"]], [1053])).toBeUndefined();
    expect(step([], [1])).toBeUndefined();
    // read in before the app knew coins
    expect(step(undefined, [1053])).toBeUndefined();
  });
});
