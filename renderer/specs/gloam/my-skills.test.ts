import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { coachFor } from "@/web/gloam/coach";
import { compareBuild } from "@/web/gloam/guide";
import { defaultGloam, type SkillInfo } from "@/web/gloam/config";
import { startGear, takeSkill } from "@/web/gloam/gear-read";
import { gemBuys, suggestedFor } from "@/web/gloam/gems";
import { bareSkills, guideSkills, putSupport } from "@/web/gloam/my-supports";
import { rolesOf } from "@/web/gloam/roles";
import { suggest } from "@/web/gloam/suggest";
import { mainSkill, setSkills, styleOf } from "@/web/gloam/style";

const gem = (name: string, level: number) =>
  parseClipboard(
    `Item Class: Skill Gems\nRarity: Gem\n${name}\n--------\nAttack, Melee\nLevel: ${level}\n--------\nRequires: Level 41\n--------\nText\n`,
  )._unsafeUnwrap();
const named = (name: string, level = 0): SkillInfo => ({
  name,
  level,
  quality: 0,
  supports: [],
  sets: [],
});

describe("skills whose supports nobody said", () => {
  it("leaves out what the guide has no supports on either", () => {
    const cfg = defaultGloam();
    cfg.readSkills = [named("Grim Bargain"), named("Eclipse")];
    expect(bareSkills(cfg)).toEqual(["Grim Bargain", "Eclipse"]);
    const skills = [
      named("Grim Bargain"),
      { ...named("Eclipse"), supports: ["Efficiency II"] },
    ];
    cfg.guide = { skillPick: 0, skillSets: [{ title: "", skills }] } as never;
    expect(bareSkills(cfg)).toEqual(["Eclipse"]);
  });
});

describe("skills without a build code", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("reads a gem in, and takes its new level later", () => {
    const read = startGear("main", [], 0);
    const first = takeSkill(gem("Shadow Assault", 9), [], read, 5);
    expect(first).toMatchObject({
      ok: true,
      say: "Read in: Shadow Assault, level 9",
    });
    expect(first.read?.at).toBe(5);
    const again = takeSkill(gem("Shadow Assault", 11), first.skills!, read);
    expect(again.skills).toHaveLength(1);
    expect(again.skills![0].level).toBe(11);
    expect(
      takeSkill(gem("Shadow Assault", 11), again.skills!, read).skills,
    ).toBeUndefined();
    expect(takeSkill(gem("Uncut Skill Gem", 9), [], read).ok).toBe(false);
  });
  it("puts a support you read on the skill before it", () => {
    const read = startGear("main", [], 0);
    const lone = takeSkill(gem("Close Combat II", 0), [], read);
    expect(lone).toMatchObject({ ok: false });
    const one = takeSkill(gem("Shadow Assault", 9), [], read);
    const low = takeSkill(gem("Close Combat I", 0), one.skills!, one.read!);
    const two = takeSkill(gem("Close Combat II", 0), low.skills!, low.read!);
    expect(two.say).toBe("Read in: Close Combat II on Shadow Assault");
    expect(two.skills![0].supports).toEqual(["Close Combat II"]);
    // a new level of the gem keeps them
    const up = takeSkill(gem("Shadow Assault", 11), two.skills!, two.read!);
    expect(up.skills![0]).toMatchObject({
      level: 11,
      supports: ["Close Combat II"],
    });
    // another skill first, then back to this one
    const other = takeSkill(gem("Eclipse", 5), up.skills!, up.read!);
    const back = takeSkill(
      gem("Shadow Assault", 11),
      other.skills!,
      other.read!,
    );
    expect(back.read?.skill).toBe("Shadow Assault");
    // no more than five
    const full = ["Rapid Attacks II", "Embitter", "Execute III", "Conceal"];
    let skills = other.skills!;
    for (const n of full) skills = putSupport(skills, "Shadow Assault", n)!;
    expect(putSupport(skills, "Shadow Assault", "Second Wind II")).toBeNull();
    expect(
      takeSkill(gem("Second Wind II", 0), skills, back.read!).say,
    ).toContain("5 supports already");
  });
  it("takes over what the guide has and you haven't named", () => {
    const cfg = defaultGloam();
    expect(guideSkills(cfg)).toEqual([]);
    cfg.guide = {
      skillPick: 0,
      skillSets: [
        {
          title: "",
          main: [],
          skills: [
            { ...named("Eclipse", 19), supports: ["Conceal"] },
            named("Eclipse", 19),
            named("Shadow Assault", 20),
            named("No such skill", 1),
          ],
        },
      ],
    } as never;
    setSkills(cfg, [named("Shadow Assault", 14)]);
    // not its level: that one is the guide's
    expect(guideSkills(cfg)).toEqual([
      { ...named("Eclipse"), supports: ["Conceal"] },
    ]);
  });
  it("goes by them: how you play, your priorities, the coach", () => {
    const cfg = defaultGloam();
    cfg.chars[0].className = "Shadow";
    expect(coachFor(cfg)).not.toBeNull();
    // nothing said of the class: its skills give it away, but silence doesn't
    const blank = defaultGloam();
    expect(coachFor(blank)).toBeNull();
    setSkills(blank, [named("Eclipse")]);
    expect(coachFor(blank)).not.toBeNull();
    const before = { ...cfg.weights };
    setSkills(cfg, [named("Spark"), named("Orb of Storms")]);
    // a Shadow who casts is no Eclipse Assassin
    expect(coachFor(cfg)).toBeNull();
    expect(mainSkill(cfg)).toBe("Spark");
    expect(styleOf(cfg)).toMatchObject({ known: true, way: "spell" });
    // there may be more that weren't named
    expect(styleOf(cfg).sure).toBe(false);
    expect(cfg.weights).not.toEqual(before);
    const names = rolesOf(cfg).flatMap((r) => r.skills.map((s) => s.name));
    expect(names.sort()).toEqual(["Orb of Storms", "Spark"]);
    setSkills(cfg, [named("Eclipse"), named("Shadow Assault")]);
    expect(coachFor(cfg)).not.toBeNull();
    expect(cfg.weights).toEqual(before);
  });
  it("doesn't say you lack what you only haven't read in", () => {
    const cfg = defaultGloam();
    cfg.chars[0].className = "Shadow";
    setSkills(cfg, [named("Shadow Assault")]);
    const who = {
      importedAt: 1,
      level: 84,
      className: "Shadow",
      ascendancy: "Assassin",
      stats: {},
      skills: [named("Shadow Assault")],
      unread: [],
    };
    const shroud = () => coachFor(cfg)!.maps.find((s) => s.skill === "Shroud")!;
    const build = {
      name: "A guide",
      importedAt: 1,
      className: "Shadow",
      ascendancy: "Assassin",
      skillSets: [
        {
          title: "",
          main: ["Shadow Assault"],
          skills: [
            { ...named("Shadow Assault"), supports: ["Embitter"] },
            named("Blade of Night"),
          ],
        },
      ],
      skillPick: 0,
      gearSets: [],
      gearPick: 0,
      done: [],
    };
    cfg.guide = build;
    cfg.character = { ...who, made: "A guide" };
    // its level isn't known either, so there is nothing to raise
    cfg.level = 84;
    const raise = () =>
      suggest(cfg, () => 1).filter((x) => x.title.startsWith("Raise "));
    expect(raise()).toEqual([]);
    cfg.character.skills = [named("Shadow Assault", 14)];
    expect(raise()).toHaveLength(1);
    cfg.character.skills = who.skills;
    expect(shroud()).toMatchObject({ unread: true });
    expect(compareBuild(cfg)!.todo.map((c) => c.todo)).toEqual([]);
    expect(compareBuild(cfg)!.unseen.map((c) => c.name)).toEqual([
      "Blade of Night",
    ]);
    // a code holds everything, so what isn't in it is missing
    cfg.character = who;
    expect(shroud().unread).toBeUndefined();
    expect(shroud().missing).toBeTruthy();
    expect(compareBuild(cfg)!.unseen).toEqual([]);
    expect(compareBuild(cfg)!.todo.map((c) => c.todo)).toContain(
      "Get Blade of Night",
    );
  });
  it("names supports and levels to buy, for what it knows", () => {
    const cfg = defaultGloam();
    cfg.chars[0].className = "Huntress";
    cfg.level = 84;
    expect(gemBuys(cfg, () => 5)).toEqual([]);
    setSkills(cfg, [named("Spark"), named("Orb of Storms", 9)]);
    const ids = gemBuys(cfg, () => 5).map((b) => b.id);
    expect(ids.filter((id) => id.startsWith("support-Spark-"))).not.toEqual([]);
    // no level is known of Spark, so nothing is said of it
    expect(ids).not.toContain("level-Spark");
    expect(ids).toContain("level-Orb of Storms");
    expect(suggestedFor("Brutality I", cfg)).toEqual([]);
    const pick = ids.find((id) => id.startsWith("support-Spark-"))!;
    expect(suggestedFor(pick.slice(14), cfg)[0]).toBe("Spark");
    // a Shadow who named one skill may well have Eclipse
    cfg.chars[0].className = "Shadow";
    setSkills(cfg, [named("Shadow Assault")]);
    expect(
      gemBuys(cfg, () => 5).filter((b) => b.id.startsWith("get-")),
    ).toEqual([]);
  });
  it("makes raising a gem a step, for the ones with a level", () => {
    const cfg = defaultGloam();
    cfg.chars[0].className = "Huntress";
    cfg.level = 84;
    setSkills(cfg, [named("Orb of Storms", 9), named("Spark", 11)]);
    const gems = () =>
      suggest(cfg, () => 5)
        .filter((s) => s.group === "skill")
        .map((s) => s.title);
    // the one your damage comes from goes first
    expect(mainSkill(cfg)).toBe("Spark");
    expect(gems()).toEqual([
      "Raise Spark to level 19",
      "Raise Orb of Storms to level 19",
    ]);
    // a third more damage for 5 exalted goes before any piece of gear
    cfg.res = { fire: 10, cold: 10, lightning: 10, chaos: 0 };
    cfg.worn = [{ slot: "Helmet", name: "Dim Hat", mods: [] }];
    const all = suggest(cfg, () => 5).map((s) => s.title);
    const at = (t: RegExp) => all.findIndex((x) => t.test(x));
    expect(at(/^Replace/)).toBeGreaterThan(at(/^Raise Spark/));
    expect(at(/^Raise Orb/)).toBeGreaterThan(at(/^Replace/));
    setSkills(cfg, [named("Spark")]);
    expect(gems()).toEqual([]);
  });
});
