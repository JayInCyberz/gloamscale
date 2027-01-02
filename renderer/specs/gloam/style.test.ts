import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { setupTests } from "@specs/vitest.setup";
import { parseClipboard } from "@/parser";
import { evaluateFit, scoreLine } from "@/web/gloam/build";
import { readWaystone } from "@/web/gloam/maps";
import { selfFound } from "@/web/gloam/self-found";
import { deathCost } from "@/web/gloam/xp";
import { gainOf } from "@/web/gloam/gains";
import {
  DEFAULT_WEIGHTS,
  defaultGloam,
  type GloamConfig,
  type SkillInfo,
  type WornItem,
} from "@/web/gloam/config";
import { gemBuys, jewelKinds, jewelStats, judgeJewel } from "@/web/gloam/gems";
import { weightsFor } from "@/web/gloam/kit";
import { build, gearFor, presetsFor, WAY } from "@/web/gloam/regex";
import { rolesOf } from "@/web/gloam/roles";
import { tradeIdOf } from "@/web/gloam/shop";
import {
  factsOf,
  freshWeights,
  mainSkill,
  sayStyle,
  setStrongest,
  styleOf,
  uselessFor,
  weightsForStyle,
  wrongWeapon,
} from "@/web/gloam/style";
import { SKILL_ROWS, SUPPORT_ROWS } from "@/web/gloam/skill-data";
import { suggest, wantIn } from "@/web/gloam/suggest";
import { worthOf } from "@/web/gloam/tree";
import { roleOf, WEAPON_KINDS, weaponsNow, wishFor } from "@/web/gloam/weapons";

const skill = (name: string, level = 15, supports: string[] = []) =>
  ({ name, level, quality: 0, supports, sets: [1, 2] }) as SkillInfo;
const piece = (slot: string, category: string): WornItem => ({
  slot,
  category,
  name: category,
  rarity: "Rare",
  mods: [],
});
function who(
  className: string,
  skills: SkillInfo[],
  more: Partial<GloamConfig> = {},
  stats: Record<string, number> = { Life: 2000, EnergyShield: 100 },
): GloamConfig {
  const cfg = defaultGloam();
  cfg.level = 80;
  cfg.weights = weightsFor(className);
  cfg.character = {
    importedAt: 1,
    level: 80,
    className,
    ascendancy: "",
    stats,
    skills,
    unread: [],
  };
  cfg.res = { cold: 40, chaos: 0, lightning: 75, fire: 75 };
  return Object.assign(cfg, more);
}
const S3 = ["a", "b", "c"];
const spark = (more: Partial<GloamConfig> = {}) =>
  who("Sorceress", [skill("Spark", 18, S3), skill("Blink", 10)], {
    worn: [piece("Set I main hand", "Wand"), piece("Set I off hand", "Focus")],
    ...more,
  });
const bow = () =>
  who("Ranger", [skill("Lightning Arrow", 18, S3), skill("Herald of Ice")], {
    worn: [piece("Set I main hand", "Bow"), piece("Set I off hand", "Quiver")],
  });
const minions = () =>
  who("Witch", [
    skill("Skeletal Sniper", 18, S3),
    skill("Vulnerability", 5),
    skill("Pain Offering", 9),
  ]);
const assassin = () => {
  const cfg = who("Shadow", [
    skill("Blade of Night", 14, S3),
    skill("Eclipse", 13),
    skill("Shroud", 3),
  ]);
  cfg.character!.ascendancy = "Assassin";
  cfg.weights = { ...DEFAULT_WEIGHTS };
  return cfg;
};
beforeAll(async () => {
  await setupTests();
  await init("en");
});

describe("how a character plays", () => {
  it("is read off the skills", () => {
    expect(styleOf(spark())).toMatchObject({
      main: "Spark",
      way: "spell",
      attacks: false,
      hits: ["Lightning"],
    });
    expect(sayStyle(styleOf(bow()))).toBe("Lightning Arrow, a ranged attack");
    expect(styleOf(minions())).toMatchObject({ way: "minion", minions: true });
    expect(styleOf(assassin())).toMatchObject({ eclipse: true, melee: true });
  });
  it("goes by the import's main skill, and yours before that", () => {
    const cfg = who("Sorceress", [
      skill("Spark", 18, S3),
      skill("Ice Nova", 12),
    ]);
    cfg.character!.main = ["Ice Nova"];
    expect(mainSkill(cfg)).toBe("Ice Nova");
    cfg.play = { main: "Spark", ssf: false, hard: false };
    expect(mainSkill(cfg)).toBe("Spark");
    cfg.play.main = "One you dropped";
    expect(mainSkill(cfg)).toBe("Ice Nova");
  });
  it("falls back on the class before anything is read in", () => {
    const cfg = defaultGloam();
    cfg.chars[0].className = "Witch";
    expect(styleOf(cfg)).toMatchObject({ way: "spell", known: false });
    expect(uselessFor("+45% to Cold Resistance", styleOf(cfg))).toBeNull();
  });
  it("never leaves an old character without its settings", () => {
    const cfg = spark();
    delete (cfg as Partial<GloamConfig>).play;
    expect(styleOf(cfg)).toMatchObject({ ssf: false, hard: false });
  });
});

describe("mods that do nothing", () => {
  const caster = styleOf(spark());
  const archer = styleOf(bow());
  it.each([
    ["12% increased Attack Speed", "attack"],
    ["Adds 5 to 10 Cold damage to Attacks", "attack"],
    ["+120 to Accuracy Rating", "attack"],
    ["+2 to Level of all Minion Skills", "minion"],
    ["+2 to Level of all Cold Spell Skills", "cold spell"],
    ["Minions deal 20% increased Damage", "minions"],
    ["35% increased Cold Damage", "cold damage"],
  ])("%s, for a caster", (line, why) => {
    expect(uselessFor(line, caster)).toContain(why);
  });
  it.each([
    "+2 to Level of all Spell Skills",
    "+2 to Level of all Lightning Spell Skills",
    "57% more Spell Damage",
    "20% increased Cast Speed",
    "30% increased Critical Hit Chance",
    "+80 to maximum Life",
    "+30% to Chaos Resistance",
    "35% increased Lightning Damage",
    "25% increased Curse Duration on you",
  ])("%s helps a caster", (line) => {
    expect(uselessFor(line, caster)).toBeNull();
  });
  it("knows what a bow has no use for", () => {
    expect(uselessFor("+3 to Level of all Melee Skills", archer)).toBeTruthy();
    expect(uselessFor("20% increased Spell Damage", archer)).toBeTruthy();
    expect(
      uselessFor("+3 to Level of all Projectile Skills", archer),
    ).toBeNull();
    expect(uselessFor("10% increased Damage with Maces", archer)).toBeTruthy();
    expect(uselessFor("10% increased Damage with Bows", archer)).toBeNull();
  });
  it("says nothing with a skill it doesn't know", () => {
    const cfg = spark();
    cfg.character!.skills.push(skill("Something New"));
    expect(uselessFor("12% increased Attack Speed", styleOf(cfg))).toBeNull();
  });
  it("knows Chaos Inoculation", () => {
    const ci = styleOf(
      who("Sorceress", [skill("Spark")], {}, { Life: 1, EnergyShield: 6000 }),
    );
    expect(ci.ci).toBe(true);
    expect(uselessFor("+25% to Chaos Resistance", ci)).toContain("immune");
    expect(uselessFor("+90 to maximum Life", ci)).toContain("life at 1");
    expect(uselessFor("+90 to maximum Energy Shield", ci)).toBeNull();
    expect(weightsForStyle(ci)).toMatchObject({ life: 0, chaosRes: 0, es: 5 });
  });
  it("leaves the Eclipse Assassin's own mods alone", () => {
    const s = styleOf(assassin());
    for (const line of [
      "120% increased Physical Damage",
      "Adds 5 to 10 Cold Damage",
      "20% increased Attack Speed",
      "+3 to Level of all Melee Skills",
      "+45% to Chaos Resistance",
      "30% increased Darkness gained",
    ])
      expect(uselessFor(line, s)).toBeNull();
  });
});

describe("priorities", () => {
  it("stay as they were for the Eclipse Assassin", () => {
    const cfg = assassin();
    freshWeights(cfg);
    expect(cfg.weights).toEqual(DEFAULT_WEIGHTS);
  });
  it("follow the skills until you move one", () => {
    const cfg = minions();
    expect(freshWeights(cfg)).toBe(true);
    expect(cfg.weights).toMatchObject({ minionLevel: 5, attackSpeed: 0 });
    cfg.play = { ...cfg.play, hard: true };
    freshWeights(cfg);
    expect(cfg.weights.life).toBe(4);
    cfg.weights.rarity = 4;
    cfg.character!.skills = [skill("Spark", 18, S3)];
    expect(freshWeights(cfg)).toBe(false);
    expect(cfg.weights.minionLevel).toBe(5);
  });
  it("go by the defence your gear is built on, before it gets big", () => {
    const blades = (stats: Record<string, number>) =>
      who(
        "Shadow",
        [skill("Whirling Blades", 11, S3)],
        {
          worn: [piece("Set I main hand", "Dagger")],
        },
        stats,
      );
    // a level 74 Shadow in evasion gear, with 58 energy shield from one piece
    const ev = styleOf(blades({ Life: 1191, Evasion: 1177, EnergyShield: 58 }));
    expect(ev.evades).toBe(true);
    expect(weightsForStyle(ev)).toMatchObject({ evasion: 2, es: 0 });
    // half and half keeps both
    const both = styleOf(
      blades({ Life: 1191, Evasion: 900, EnergyShield: 200 }),
    );
    expect(weightsForStyle(both)).toMatchObject({ evasion: 2, es: 2 });
    // too little of anything says nothing yet
    const bare = styleOf(blades({ Life: 300, Evasion: 120, EnergyShield: 10 }));
    expect(bare.evades).toBe(false);
  });
  it("tell projectile levels from melee ones", () => {
    expect(weightsForStyle(styleOf(bow()))).toMatchObject({
      projLevel: 4,
      meleeLevel: 0,
    });
  });
  it("keep a minion's crits apart from yours", () => {
    const as = (ref: string) =>
      scoreLine("Sceptres", true, ref, 20, {
        line: ref,
        shown: ref,
        second: false,
      }).key;
    expect(as("Minions have #% increased Critical Hit Chance")).toBe(
      "minionDmg",
    );
    expect(as("#% increased Critical Hit Chance")).toBe("critChance");
    expect(as("#% more Spell Damage")).toBe("spellDmg");
  });
});

describe("weapons", () => {
  it("can be searched for, every kind", () => {
    for (const cfg of [spark(), bow(), minions(), assassin()]) {
      const s = styleOf(cfg);
      for (const kind of Object.keys(WEAPON_KINDS)) {
        for (const w of wishFor(kind, s))
          expect(tradeIdOf(w.key)).toMatch(/^\w+\./);
      }
    }
  });
  it("are looked for by what you hold", () => {
    expect(wantIn("Set I main hand", spark())).toMatchObject({
      category: "Wand",
    });
    expect(wantIn("Set I off hand", bow())!.any.map((w) => w.key)).toContain(
      "projLevel",
    );
    // a focus holds resistances like armour does
    expect(wantIn("Set I off hand", spark())!.must[0].key).toBe("coldRes");
    expect(roleOf("Warstaff")).toBe("hit");
  });
  it("are missed when a skill can't do without", () => {
    const cfg = bow();
    cfg.character!.skills.push(skill("Ice Strike"));
    expect(wrongWeapon(cfg)).toEqual([
      { skill: "Ice Strike", needs: ["Warstaff"] },
    ]);
    expect(suggest(cfg).map((s) => s.title)).toContain(
      "Ice Strike needs a quarterstaff",
    );
    // nothing is known about the hands
    cfg.worn = [];
    expect(wrongWeapon(cfg)).toEqual([]);
  });
});

describe("gems and jewels", () => {
  const cost = () => 1;
  it("raise the main skill first, by its own growth", () => {
    const buys = gemBuys(spark(), cost);
    expect(buys[0].id).not.toContain("Blink");
    const own = gemBuys(who("Sorceress", [skill("Spark", 10, S3)]), cost);
    const level = own.find((b) => b.id === "level-Spark")!;
    const more = Number(/About (\d+)%/.exec(level.what)![1]);
    expect(more).toBeGreaterThan(100);
  });
  it("offer the game's own supports that aren't there yet", () => {
    const cfg = who("Sorceress", [skill("Spark", 18, ["Pierce II"])]);
    const ids = gemBuys(cfg, cost).map((b) => b.id);
    expect(ids.filter((i) => i.startsWith("support-"))).toHaveLength(3);
    expect(ids.join()).not.toContain("Pierce");
  });
  it("pick jewel rolls for the way you play", () => {
    const cfg = minions();
    const [first] = jewelKinds(cfg);
    const stats = jewelStats(cfg);
    expect(first.base).toBe("Sapphire");
    expect(first.before.map((k) => stats[k].label)).toContain("Minion damage");
    expect(
      judgeJewel(["Minions deal 12% increased Damage"], stats).helps,
    ).toHaveLength(1);
    expect(judgeJewel(["4% increased Attack Speed"], stats).helps).toEqual([]);
    const labels = (c: GloamConfig) =>
      jewelKinds(c).flatMap((k) =>
        [...k.before, ...k.after].map((x) => jewelStats(c)[x].label),
      );
    expect(labels(bow())).toContain("Attack speed");
    expect(labels(spark())).toContain("Cast speed");
  });
});

describe("the rest of the advice", () => {
  it("sorts skills by the part they play", () => {
    const roles = rolesOf(minions()).map((r) => [
      r.name,
      r.skills.map((s) => s.name),
    ]);
    expect(roles).toEqual([
      ["Before you hit", ["Vulnerability"]],
      ["Set up", ["Pain Offering"]],
      ["Your damage", ["Skeletal Sniper"]],
    ]);
  });
  it("makes searches that fit the box", () => {
    for (const cfg of [spark(), bow(), minions(), assassin()]) {
      const s = styleOf(cfg);
      const gear = gearFor(weaponsNow(cfg, s));
      for (const hard of [false, true]) {
        for (const p of presetsFor(cfg, { ...s, hard })) {
          const groups = p.kind === "way" ? WAY : gear;
          const out = build(groups, p.picks);
          expect(out.over).toBe(false);
          // every pick is one the page knows
          for (const x of p.picks)
            expect(
              groups
                .find((g) => g.name === x.group)
                ?.items.some((i) => i.label === x.label),
              `${p.name}: ${x.label}`,
            ).toBe(true);
        }
      }
    }
  });
  it("searches for the weapon base that fits the build best", () => {
    const cfg = assassin();
    const s = styleOf(cfg);
    const best = () =>
      presetsFor(cfg, s).find((p) => p.name.startsWith("Best for your build"));
    expect(best()).toBeUndefined();
    const bases = ["Crescent Dagger"];
    cfg.loot.special = { char: cfg.charId, bases };
    const out = build(gearFor(weaponsNow(cfg, s), bases), best()!.picks);
    expect(out.text).toContain("crescent dagger");
    // another character's base says nothing about this one
    cfg.loot.special = { char: "other", bases };
    expect(best()).toBeUndefined();
  });
  it("values the tree for a caster", () => {
    const cfg = spark();
    freshWeights(cfg);
    const needs = { weights: cfg.weights, res: cfg.res, style: styleOf(cfg) };
    const worth = (line: string) => worthOf([line], needs).value;
    expect(worth("10% increased Spell Damage")).toBeGreaterThan(2);
    expect(worth("3% increased Attack Speed")).toBe(0);
    expect(worth("10% increased Damage with Daggers")).toBe(0);
  });
  it("estimates a caster's damage, and says nothing for minions", () => {
    const line = (text: string, key: string, value: number) => ({
      text,
      key,
      value,
      els: [],
      quality: 1,
      demand: 1,
    });
    const cfg = spark();
    const me = (c: GloamConfig) => ({
      res: c.res,
      worn: c.worn,
      stats: c.character!.stats,
      style: styleOf(c),
    });
    const up = gainOf(me(cfg), "Set I main hand", [
      line("+2 to Level of all Spell Skills", "skillLevel", 2),
    ]);
    expect(up.rough).toBe(true);
    expect(up.damage).toBeGreaterThan(0.2);
    expect(up.damage).toBeLessThan(0.4);
    const none = gainOf(me(cfg), "Gloves", [
      line("12% increased Attack Speed", "attackSpeed", 12),
    ]);
    expect(none.damage).toBe(0);
    expect(gainOf(me(minions()), "Gloves", []).damage).toBeNull();
  });
});

describe("waystones", () => {
  const stone = (...mods: string[]) =>
    parseClipboard(
      `Item Class: Waystones
Rarity: Rare
Grim Path
Waystone (Tier 10)
--------
Item Level: 75
--------
${mods.map((m, i) => `{ ${i % 2 ? "Suffix" : "Prefix"} Modifier "x" (Tier: 1) }\n${m}`).join("\n")}`,
    )._unsafeUnwrap();
  const said = (cfg: GloamConfig, ...mods: string[]) =>
    readWaystone(stone(...mods), cfg.res, styleOf(cfg));
  it("say nothing about chaos damage with Chaos Inoculation", () => {
    const mod = "Monsters deal 17(15-20)% of Damage as Extra Chaos";
    expect(said(spark(), mod).dangers).toHaveLength(1);
    const ci = spark();
    ci.character!.stats = { Life: 1, EnergyShield: 6000 };
    expect(said(ci, mod).dangers).toHaveLength(0);
  });
  it("judge every mod a waystone can have", () => {
    const cfg = spark();
    cfg.res = { fire: 20, cold: -26, lightning: 13, chaos: 0 };
    const bad = said(
      cfg,
      "Area has patches of Shocked Ground",
      "Monster have 90(80-99)% increased Elemental Ailment Application",
      "Area has patches of Ignited Ground",
      "Monsters have 95(90-100)% increased Stun Buildup",
    );
    expect(bad.tone).toBe("low");
    expect(bad.dangers.map((d) => d.text)).toEqual([
      "They freeze, shock and ignite you more easily",
      "Shocked ground",
      "Ignited ground",
      "They stun you more easily",
    ]);
    expect(bad.dangers[0].why).toContain("-26% cold resistance");
    expect(
      said(cfg, "Area has patches of Chilled Ground").dangers[0].text,
    ).toBe("Chilled ground");
    // only who lives on it needs to know
    const acc = "Monsters have 45(40-50)% increased Accuracy Rating";
    const arm =
      "Monsters Break Armour equal to 40(30-45)% of Physical Damage dealt";
    const of = (evades: boolean, armoured: boolean) =>
      readWaystone(stone(acc, arm), cfg.res, {
        ...styleOf(cfg),
        evades,
        armoured,
      }).dangers.map((d) => d.text);
    expect(of(true, false)).toEqual(["45% more monster accuracy"]);
    expect(of(false, true)).toEqual(["They break your armour"]);
    const cool = "Players have 27(30-25)% less Cooldown Recovery Rate";
    const style = { ...styleOf(cfg), kinds: new Set(["Cooldown"]) };
    expect(
      readWaystone(stone(cool), cfg.res, style).dangers.map((d) => d.text),
    ).toEqual(["27% slower cooldowns"]);
  });
});

describe("self-found", () => {
  const item = (...mods: string[]) =>
    parseClipboard(
      `Item Class: Rings
Rarity: Rare
Grim Band
Sapphire Ring
--------
Item Level: 75
--------
${mods.map((m) => `{ Suffix Modifier "x" (Tier: 1) }\n${m}`).join("\n")}`,
    )._unsafeUnwrap();
  it("keeps what you'd wear and skips the rest, with no talk of selling", () => {
    const cfg = spark();
    cfg.play = { main: null, ssf: true, hard: false };
    const call = (...mods: string[]) => {
      const it_ = item(...mods);
      return selfFound(it_, evaluateFit(it_, cfg))!;
    };
    expect(
      call(
        "+38(36-40)% to Cold Resistance",
        "+20(18-22)% to Chaos Resistance",
        "+15(12-15)% increased Cast Speed",
      ).kind,
    ).toBe("KEEP");
    const bad = call("+7(6-10)% to Fire Resistance");
    expect(bad.kind).toBe("SKIP");
    expect(bad.why).not.toMatch(/list|sell it for/i);
  });
});

describe("what a death costs", () => {
  it("is nothing in the campaign and a tenth in maps", () => {
    expect(deathCost(64)).toBe(0);
    expect(deathCost(65)).toBe(0.1);
    expect(deathCost(80, true)).toBeCloseTo(0.025);
  });
});

describe("the skill data", () => {
  it("is whole", () => {
    for (const [name, row] of Object.entries(SKILL_ROWS)) {
      const f = factsOf(name)!;
      expect(f.grows, name).toBeLessThan(0.4);
      for (const at of row[4]) expect(SUPPORT_ROWS[at], name).toBeDefined();
    }
  });
});

describe("the skill the code points at", () => {
  const skill = (name: string, supports: number): SkillInfo => ({
    name,
    level: 18,
    quality: 0,
    supports: Array(supports).fill("Rapid Attacks I"),
    sets: [1],
  });
  const cfg = defaultGloam();
  cfg.character = {
    className: "Shadow",
    level: 74,
    code: "far",
    main: ["Whirling Blades"],
    skills: [skill("Whirling Blades", 3), skill("Shadow Assault", 2)],
    stats: {},
    unread: [],
  } as never;
  const does = (blades: number, assault: number) =>
    setStrongest("far", "Shadow Assault", {
      "Whirling Blades": blades,
      "Shadow Assault": assault,
    });
  it("gives way to one that does several times as much", () => {
    expect(mainSkill(cfg)).toBe("Whirling Blades");
    does(37, 156);
    expect(mainSkill(cfg)).toBe("Shadow Assault");
    // twice as much can be a boss skill beside the one you clear with
    does(80, 156);
    expect(mainSkill(cfg)).toBe("Whirling Blades");
    // the engine knows nothing of it, so there is nothing to compare
    does(0, 156);
    expect(mainSkill(cfg)).toBe("Whirling Blades");
  });
  it("unless you picked it yourself", () => {
    does(37, 156);
    cfg.play = { main: "Whirling Blades", ssf: false, hard: false };
    expect(mainSkill(cfg)).toBe("Whirling Blades");
  });
});
