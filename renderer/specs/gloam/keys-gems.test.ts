import { describe, expect, it } from "vitest";
import type { ParsedItem } from "@/parser";
import type { GloamConfig } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { sayKeyOrGem } from "@/web/gloam/keys-gems";

const say = (item: object, cfg: GloamConfig = defaultGloam(), level = 84) =>
  sayKeyOrGem(item as ParsedItem, cfg, level, () => "105 ex");
const gem = (refName: string) => ({ info: { refName } });
const skill = (name: string, level: number) => ({
  name,
  level,
  quality: 0,
  supports: [],
  sets: [1],
});

describe("uncut gems and trial keys", () => {
  it("knows the level a gem asks for and which of yours it lifts", () => {
    expect(say(gem("Uncut Skill Gem (Level 20)"))).toContain(
      "needs character level 90, and you are 84",
    );
    expect(say(gem("Uncut Skill Gem (Level 19)"))).toContain("you can use it");
    const cfg = {
      ...defaultGloam(),
      character: {
        stats: {},
        skills: [skill("Shadow Assault", 17), skill("Blade of Night", 19)],
      },
    } as unknown as GloamConfig;
    expect(say(gem("Uncut Skill Gem (Level 19)"), cfg)).toBe(
      "It would lift one of yours to level 19: Shadow Assault (now 17).",
    );
    // the one that gains goes first, whatever its level
    const two = {
      ...cfg,
      character: {
        ...cfg.character!,
        skills: [skill("Shroud", 3), skill("Shadow Assault", 17)],
      },
    } as GloamConfig;
    const real = {
      adds: (name: string) => ({ more: name === "Shroud" ? 0 : 0.14 }),
    } as never;
    expect(
      sayKeyOrGem(
        gem("Uncut Skill Gem (Level 19)") as ParsedItem,
        two,
        99,
        () => "",
        [],
        real,
      ),
    ).toBe(
      "It would lift one of yours to level 19: Shadow Assault (now 17, +14% damage) and Shroud (now 3, no more damage).",
    );
    cfg.character!.stats = { Str: 50, Dex: 60, Int: 200 };
    expect(say(gem("Uncut Skill Gem (Level 19)"), cfg)).toMatch(
      /Shadow Assault \(now 17, needs \d+ more Dexterity first\)/,
    );
    expect(say(gem("Uncut Skill Gem (Level 16)"), cfg)).toContain("to sell");
    // nothing is known of your spirit gems, so nothing is said about them
    expect(say(gem("Uncut Spirit Gem (Level 16)"), cfg)).toContain(
      "It cuts a new skill",
    );
    cfg.character!.made = "A guide";
    expect(say(gem("Uncut Skill Gem (Level 16)"), cfg)).toBe(
      "The skill gems you read in are at level 16 or higher. Keep it if another of yours is lower, else sell it.",
    );
  });

  it("names the support of your list that an uncut gem cuts", () => {
    const name = "Uncut Support Gem (Level 5)";
    const buys = [
      { buy: name, title: "Close Combat II on Shadow Assault", what: "Hurts." },
      { buy: "Uncut Support Gem (Level 1)", title: "Other", what: "" },
    ];
    const say = (b: typeof buys) =>
      sayKeyOrGem(gem(name) as ParsedItem, defaultGloam(), 84, () => "", b);
    expect(say(buys)).toBe(
      "Keep it for yourself: it cuts Close Combat II on Shadow Assault. Hurts.",
    );
    expect(say([])).toBe("It cuts a support gem of level 5 or lower.");
  });

  it("says where a trial key leads", () => {
    const key = (refName: string, trials: object) => ({
      info: { refName },
      areaLevel: 80,
      trials,
    });
    expect(say(key("Djinn Barya", { numberOfTrials: 4 }))).toMatch(
      /4 floors long.* 8 ascendancy points in all\. Zarokh/,
    );
    expect(
      say(key("Inscribed Ultimatum", { ultimatumHint: "Deadly" })),
    ).toMatch(/ 6 ascendancy points .* Deadly Fate, worth 105 ex\.$/);
    const relic = { category: "Relic", rawText: "+8% to Honour Resistance" };
    expect(say({ ...gem("Urn Relic"), ...relic })).toContain("has 8%, and");
    expect(say(gem("Chaos Orb"))).toBe("");
  });
});
