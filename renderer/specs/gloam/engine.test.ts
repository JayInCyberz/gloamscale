// Path of Building's own engine as the app runs it. The numbers to match were read
// from the unchanged Path of Building PoE2 (commit 1c42e59, and the same with fcd1c18) for the same build.
import fs from "fs";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Engine,
  openEngine,
  treeOf,
  withCampaign,
  xmlOf,
} from "../../../main/src/pob/engine";
import {
  type EngineChange,
  type EngineLack,
  type EngineSkill,
  type EngineVitals,
  olderPatch,
  TREE_NOW,
} from "../../../ipc/engine";
import { ENEMY_IS, YOU_HAVE } from "@/web/gloam/fight-states";
import { linesFor } from "@/web/gloam/what-adds";
import type { PlayStyle } from "@/web/gloam/style";
import { newTree, pathTo } from "@/web/gloam/tree-edit";
import { openTree, type RawTree, startOf } from "@/web/gloam/tree";

const read = (f: string) =>
  fs.readFileSync(path.join(__dirname, f), "utf8").trim();
const dir = path.join(__dirname, "../../../main/pob");

const ring = (mod: string) =>
  `Item Class: Rings\r\nRarity: Rare\r\nGale Loop\r\nIron Ring\r\n--------\r\nItem Level: 60\r\n--------\r\n${mod}\r\n`;

let pob: Engine;
beforeAll(async () => {
  pob = await openEngine(dir);
}, 60_000);

const open = (xml: string, enemy: "None" | "Boss" | "Pinnacle" = "Pinnacle") =>
  pob.ask({ do: "open", xml, worn: [], enemy });
const named = (list: EngineSkill[], name: string) =>
  list.find((s) => s.name.startsWith(name))!;

describe("the damage engine", () => {
  it("says what every skill does, minions and damage over time included", () => {
    const { skills, unread } = open(read("pob-mixed.xml"));
    expect(unread).toEqual([]);
    const each = (name: string) => named(skills, name);
    expect(each("Skeletal Sniper").minion).toBeCloseTo(21.2625, 3);
    expect(each("Raise Zombie").minion).toBeCloseTo(16.59, 2);
    expect(each("Raise Zombie").limit).toBe(10);
    expect(each("Skeletal Arsonist").minion).toBeCloseTo(32.845, 2);
    expect(each("Spark").own).toBeCloseTo(49.05, 2);
    expect(each("Essence Drain").own).toBeCloseTo(136.425, 2);
    expect(each("Contagion").own).toBeCloseTo(44.4, 2);
  });

  it("knows what kind of mod a line is where the code or copy leaves it out", () => {
    const life = (mod: string) =>
      pob.ask({
        do: "open",
        xml: read("pob-mixed.xml"),
        worn: [{ slot: "Left ring", text: ring(mod) }],
        enemy: "Pinnacle",
      }).stats!.life;
    // the first bonus: 30 life with one worn piece that has a life mod
    const grant = "Grants Lesser Vitae Affinity";
    const without = life("+50 to maximum Life");
    expect(life(`+50 to maximum Life\r\n${grant}`)).toBeGreaterThan(without);
  });

  it("knows a build that was made for an older patch", () => {
    const now = JSON.parse(
      read("../../public/data/gloam/passive-tree.json"),
    ).version;
    expect(TREE_NOW).toBe(now);
    const xml = `<Tree activeSpec="2"><Spec treeVersion="1_0"></Spec><Spec title="x" treeVersion="0_5"></Spec></Tree>`;
    expect(olderPatch(treeOf(xml))).toBe("0.5");
    expect(olderPatch(treeOf(read("pob-mixed.xml")))).toBe("");
    expect(olderPatch(undefined)).toBe("");
  });

  it("puts what you wear on another base, mods and all", () => {
    const { skills } = pob.ask({
      do: "open",
      xml: read("pob-mixed.xml"),
      worn: [{ slot: "Left ring", text: ring("+10 to maximum Life") }],
      enemy: "Pinnacle",
    });
    const { group, active } = skills[0];
    const list = ["Iron Ring", "Sapphire Ring", "No Such Ring"].map((name) => ({
      slot: "Left ring",
      name,
    }));
    const got = pob.ask({ do: "rebaseGuard", group, active, list });
    expect(got[0]).toBe(0);
    expect(got[1]).toBeGreaterThan(0);
    expect(got[2]).toBe(false);
  });

  it("tries quality on a ring, for the kinds of mod it has", () => {
    const { skills } = pob.ask({
      do: "open",
      xml: read("pob-mixed.xml"),
      worn: [{ slot: "Left ring", text: ring("+100 to maximum Life") }],
      enemy: "Pinnacle",
    });
    const { group, active } = skills[0];
    const list = ["Flesh", "Tul's", "Refined"].map((name) => ({
      slot: "Left ring",
      name,
    }));
    const got = pob.ask({ do: "catalyseGuard", group, active, list });
    expect(got[0]).toBeGreaterThan(0);
    expect(got[1]).toBe(0);
    expect(got[2]).toBe(false);
  });
  it("tries a buff beside all you have, and says what Spirit it takes", () => {
    const { skills } = pob.ask({
      do: "open",
      xml: read("pob-mixed.xml"),
      worn: [],
      enemy: "Pinnacle",
    });
    const { group, active } = skills[0];
    const list = [
      { on: "Elemental Conflux", spirit: 500 },
      { on: "Elemental Conflux", spirit: 1 },
      { on: "Nothing Of The Kind", spirit: 500 },
    ];
    const [ok, dear, none] = pob.ask({ do: "buffs", group, active, list });
    expect(dear).toBe(false);
    expect(none).toBe(false);
    if (ok) expect(ok.spirit).toBeGreaterThan(20);
  });
  it("says what Spirit a buff of yours takes by switching it off", () => {
    const gem = (name: string) =>
      `<Skill enabled="true" label="" mainActiveSkill="1" set1="true" set2="true"><Gem count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" level="15" nameSpec="${name}" quality="0"/></Skill>`;
    const xml = read("pob-mixed.xml").replace(
      "</SkillSet>",
      `${gem("Ghost Dance")}${gem("Herald of Ice")}$&`,
    );
    const { skills, stats } = open(xml);
    const { group, active } = skills[0];
    const list = [["Ghost Dance"], ["Ghost Dance", "Herald of Ice"], ["No"]];
    // a support of it alone
    const dire = open(
      xml.replace(
        'nameSpec="Ghost Dance" quality="0"/>',
        '$&<Gem count="1" enableGlobal1="true" enableGlobal2="true" enabled="true" level="1" nameSpec="Direstrike II" quality="0"/>',
      ),
    );
    expect(stats.spiritLeft - dire.stats.spiritLeft).toBe(40);
    const names = [
      ["Ghost Dance/Direstrike II"],
      ["Herald of Ice/Direstrike II"],
    ];
    const [off, other] = pob.ask({ do: "without", group, active, list: names });
    expect(off && off.spirit).toBe(40);
    expect(other).toBe(false);
    open(xml);
    const ask = { do: "without", group, active, list } as const;
    const [one, two, none] = pob.ask({ ...ask, list });
    expect(none).toBe(false);
    expect(one && one.spirit).toBeGreaterThan(20);
    expect(two && one && two.spirit - one.spirit).toBeGreaterThan(20);
    // all is back on afterwards
    expect(open(xml).stats.spiritLeft).toBe(stats.spiritLeft);
    expect(pob.ask({ ...ask, list })[0]).toEqual(one);
  });

  it("says what Spirit is left with a mod more", () => {
    const { skills } = open(read("pob-mixed.xml"));
    const { group, active } = skills[0];
    const left = pob
      .ask({
        do: "vitals",
        group,
        active,
        list: [
          {},
          { line: "+30 to Spirit" },
          { line: "40% increased Reservation Efficiency of Skills" },
          { line: "40% increased Spirit Reservation Efficiency" },
          { line: "12% increased Spirit" },
        ],
      })
      .map((v) => v && v.spiritLeft);
    const [bare, more, saved, same, share] = left as number[];
    expect(more).toBe(bare + 30);
    expect(saved).toBeGreaterThan(bare + 30);
    expect(same).toBe(saved);
    expect(share).toBeGreaterThan(bare);
  });

  it("works a build out with a jewel that changes the points around it", () => {
    const tree = openTree(
      JSON.parse(read("../../public/data/gloam/passive-tree.json")) as RawTree,
    );
    const way = pathTo(tree, newTree(tree, "Shadow", "Assassin")!, 22613, 0)!;
    const jewel = `<Item id="99">Rarity: UNIQUE\nFrom Nothing\nDiamond\nItem Level: 81\nLevelReq: 0\nRadius: Small\nLimited to: 1\nImplicits: 0\nPassives in Radius of Scarred Faith can be Allocated\nwithout being connected to your tree</Item>`;
    const xml = read("pob-mixed.xml")
      .replace('nodes="5162,44683"', `nodes="5162,44683,${way.join(",")}"`)
      .replace(
        "<Sockets/>",
        '<Sockets><Socket itemId="99" nodeId="22613"/></Sockets>',
      )
      .replace(/<Item id="1">/, `${jewel}$&`);
    const { skills, stats } = open(xml);
    expect(skills.length).toBeGreaterThan(3);
    expect(stats.life).toBeGreaterThan(0);
  });

  it("counts the campaign's bonuses when the code leaves them out", () => {
    const bare = xmlOf(read("pob-import.txt"));
    const off = [
      "Act 1ClearfellBeira",
      "Act 1FreythornKing In The Mists",
      "Act 1Ogham ManorCandlemass",
      "Act 2Spires of DesharSisters of Garukhan Shrine",
      "Act 3Azak BogIgnagduk",
      "Act 3Jiquani&apos;s MachinariumBlackjaw",
      "Act 4Eye of HinekoraSilent Hall",
      "Interlude 2Khari CrossingMolten Shrine",
      "Interlude 3Kriar VillageLythara",
    ].map((n) => `<Input boolean="false" name="quest${n}"/>`);
    const said = (list: string[]) =>
      bare.replace('<ConfigSet id="1">', `$&${list.join("")}`);
    const now = open(bare).stats;
    // none at all, and all switched off, are a code that doesn't know
    for (const xml of [bare, said(off)]) {
      const { stats } = open(withCampaign(xml));
      expect(stats.cold - now.cold).toBe(10);
      expect(stats.fire - now.fire).toBe(10);
      expect(stats.spirit - now.spirit).toBe(100);
      expect(stats.life).toBeGreaterThan(now.life);
    }
    // one of them is somebody's word
    const some = open(withCampaign(said(off.slice(0, 1)))).stats;
    expect(some.cold).toBe(now.cold);
    expect(some.fire - now.fire).toBe(10);
    // twice is once, and in the campaign nothing is assumed
    expect(withCampaign(withCampaign(bare))).toBe(withCampaign(bare));
    const young = bare.replace('level="74"', 'level="40"');
    expect(withCampaign(young)).not.toContain("questAct");
  });

  it("counts a campaign character's resistance penalty for its act", () => {
    const young = xmlOf(read("pob-import.txt")).replace(
      'level="74"',
      'level="40"',
    );
    const pob = open(young).stats;
    const act3 = open(withCampaign(young)).stats;
    // Path of Building's default is the endgame's 60%, act 3 takes 20%
    expect(act3.cold - pob.cold).toBe(40);
    expect(act3.chaos).toBe(pob.chaos);
    expect(withCampaign(withCampaign(young))).toBe(withCampaign(young));
    const own = young.replace(
      '<ConfigSet id="1">',
      '$&<Input name="resistancePenalty" number="-60"/>',
    );
    expect(withCampaign(own)).toBe(own);
  });

  it("says what keeps the build alive", () => {
    const { stats } = open(xmlOf(read("pob-import.txt")));
    expect(stats.life).toBeGreaterThan(0);
    expect(stats.maxPhys).toBeGreaterThan(0);
    expect(stats.fire).toBeLessThanOrEqual(90);
    for (const n of Object.values(stats)) expect(Number.isFinite(n)).toBe(true);
  });

  it("puts other skills in the main one's place, and takes them out again", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const s = named(skills, "Shadow Assault");
    const at = { group: s.group, active: s.active };
    const [same, blade, wrong, none] = pob.ask({
      do: "skills",
      ...at,
      list: ["Shadow Assault", "Blade of Night", "Rapid Shot", "No such skill"],
    });
    if (!same || !blade) throw new Error("not worked out");
    expect(same.own).toBeCloseTo(s.own, 0);
    expect(blade.own).not.toBeCloseTo(same.own, 0);
    expect(blade.fits).toBeGreaterThan(0);
    // a dagger can't fire a crossbow
    expect([wrong, none]).toEqual([false, false]);
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
  });

  it("says what a piece would switch off for want of an attribute", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const s = skills.filter((x) => x.own > 0).sort((a, b) => b.own - a.own)[0];
    const at = { group: s.group, active: s.active };
    const boots = `Item Class: Boots\nRarity: Rare\nFar Step\nVaal Greaves\n--------\nItem Level: 80\n--------\n+30 to maximum Life`;
    const [same, heavy, bare] = pob.ask({
      do: "lacks",
      ...at,
      list: [
        [],
        [{ slot: "Boots", text: boots }],
        [{ slot: "Body armour", text: null }],
      ],
    });
    expect(same).toEqual([]);
    // the boots ask for more Strength than it has
    expect(heavy).toMatchObject([
      { attr: "Str", before: 0, off: ["Far Step, Vaal Greaves"] },
    ]);
    // the robe gave Dexterity that others live on
    expect(bare).toMatchObject([{ attr: "Dex", before: 26 }]);
    expect((bare as EngineLack[])[0].off).toContain("Eclipse");
    // and nothing sticks: the build is as it was
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
  });

  it("reads a build code and compares pieces of it", () => {
    const xml = xmlOf(read("pob-import.txt"));
    const { skills } = open(xml);
    const s = skills.filter((x) => x.own > 0).sort((a, b) => b.own - a.own)[0];
    expect(named(skills, "Shade Dash").once).toBe(true);
    expect(named(skills, "Shadow Assault").once).toBeUndefined();
    const at = { group: s.group, active: s.active };
    const [none, off, good, dead] = pob.ask({
      do: "compare",
      ...at,
      list: [
        [],
        [{ slot: "Set I main hand", text: null }],
        [
          {
            slot: "Left ring",
            text: ring("Adds 20 to 30 Cold Damage to Attacks"),
          },
        ],
        [{ slot: "Left ring", text: ring("+30 to maximum Life") }],
      ],
    }) as number[];
    expect(none).toBe(0);
    expect(off).toBeLessThan(-0.05);
    expect(good).toBeGreaterThan(dead + 0.05);
    // and nothing sticks: the build is as it was
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
  });

  it("knows what armour and evasion do for you, not only life and resistance", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const { group, active } = skills.find((x) => x.own > 0)!;
    const vest = (evasion: number, mod: string) =>
      `Item Class: Body Armours\nRarity: Rare\nGale Shell\nSlipstrike Vest\n--------\nEvasion Rating: ${evasion}\n--------\nItem Level: 70\n--------\n${mod}\n`;
    const on = (mod: string) => [{ slot: "Body armour", text: vest(500, mod) }];
    const [same, off, plain, evasion, life] = pob.ask({
      do: "guard",
      group,
      active,
      list: [
        [],
        [{ slot: "Body armour", text: null }],
        on("+5 to Strength"),
        on("100% increased Evasion Rating"),
        on("+100 to maximum Life"),
      ],
    }) as number[];
    expect(same).toBe(0);
    expect(off).toBeLessThan(plain);
    expect(evasion).toBeGreaterThan(plain + 0.03);
    expect(life).toBeGreaterThan(plain + 0.03);
  });

  it("tries runes in the empty sockets you have, and what points do for survival", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const s = skills
      .filter((x) => x.own > 0 && !x.once)
      .sort((a, b) => b.own - a.own)[0];
    const at = { group: s.group, active: s.active };
    const put = (slot: string, rune: string) => ({ slot, rune });
    const list = [
      put("Set I main hand", "Greater Storm Rune"),
      put("Set I main hand", "Greater Iron Rune"),
      put("Helmet", "Greater Storm Rune"),
      put("Left ring", "Greater Storm Rune"),
      put("Helmet", "No Such Rune"),
    ];
    const [storm, iron, helmet, ring, none] = pob.ask({
      do: "runes",
      ...at,
      list,
    });
    expect(storm).toBeGreaterThan(iron as number);
    expect(iron).toBeGreaterThan(0.02);
    expect(helmet).toBeCloseTo(0, 6);
    expect([ring, none]).toEqual([false, false]);
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
    expect(pob.ask({ do: "pointsGuard", ...at, list: [{}] })).toEqual([0]);
  });

  it("says which gear is switched off for want of an attribute", () => {
    const { attributes } = open(xmlOf(read("pob-import.txt")));
    expect(attributes!.Dex).toMatchObject({ have: 72, need: 98 });
    expect(attributes!.Dex.off).toContain("Shadow Assault");
    expect(attributes!.Str.off).toEqual([]);
  });

  it("works a skill out with the second weapons in hand", () => {
    const xml = xmlOf(read("pob-import.txt"));
    const total = (x: string, set?: number) => {
      const s = named(open(x).skills, "Shadow Assault");
      const at = { group: s.group, active: s.active };
      const [off] = pob.ask({
        do: "compare",
        ...at,
        set,
        list: [
          [
            {
              slot: "Left ring",
              text: ring("Adds 12 to 20 Cold Damage to Attacks"),
            },
          ],
        ],
      }) as number[];
      return { off, own: s.own };
    };
    // the same build with the two sets of weapons the other way round
    const swapped = xml.replace(/name="Weapon ([12])( Swap)?"/g, (_, n, sw) =>
      sw ? `name="Weapon ${n}"` : `name="Weapon ${n} Swap"`,
    );
    expect(swapped).not.toBe(xml);
    const [there, here] = [total(swapped), total(xml)];
    expect(there.own).not.toBeCloseTo(here.own, 1);
    expect(total(xml, 2).off).toBeCloseTo(there.off, 6);
    expect(total(xml, 2).off).not.toBeCloseTo(here.off, 4);
  });

  it("counts what you say is so in a fight", () => {
    const xml = xmlOf(read("pob-mixed.xml"));
    const of = (states?: string[]) => {
      const o = pob.ask({ do: "open", xml, worn: [], enemy: "Boss", states });
      return named(o.skills, "Spark");
    };
    const list = [...ENEMY_IS, ...YOU_HAVE].map((s) => s.id);
    const plain = of();
    const at = { group: plain.group, active: plain.active };
    const tried = pob.ask({ do: "states", ...at, list }) as number[];
    // it knows all of them, and is as it was after
    expect(tried.every((n) => typeof n === "number")).toBe(true);
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
    const shock = tried[0];
    expect(shock).toBeGreaterThan(0.1);
    expect(of(["conditionEnemyShocked"]).own / plain.own - 1).toBeCloseTo(
      shock,
      6,
    );
    // and one that counts already is tried by leaving it out
    expect(
      pob.ask({ do: "states", ...at, list: ["conditionEnemyShocked"] })[0],
    ).toBeCloseTo(1 / (1 + shock) - 1, 6);
    // a build can come with it ticked, and you can say it isn't so
    const own = xml.replace(
      /<ConfigSet [^>]*[^/]>/,
      `$&<Input name="conditionEnemyShocked" boolean="true"/>`,
    );
    expect(own).not.toBe(xml);
    const said = (states?: string[]) =>
      pob.ask({ do: "open", xml: own, worn: [], enemy: "Boss", states });
    const ticked = said();
    expect(ticked.states).toContain("conditionEnemyShocked");
    expect(named(ticked.skills, "Spark").own).toBeCloseTo(
      plain.own * (1 + shock),
      4,
    );
    const no = said(["!conditionEnemyShocked"]);
    expect(no.states).not.toContain("conditionEnemyShocked");
    expect(named(no.skills, "Spark").own).toBeCloseTo(plain.own, 4);
  });

  it("counts an attack as ambushing while Eclipse is on", () => {
    const xml = read("pob-mixed.xml");
    expect(open(xml).ambush).toBe(false);
    // a dagger build of our own making, with and without the gem
    const gem = (name: string, id: string) =>
      `<Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" variantId="${id}" level="10" quality="0" enabled="true" count="1"/></Skill>`;
    const dagger =
      "Item Class: Daggers\r\nRarity: Rare\r\nGale Thorn\r\nOrnate Knife\r\n--------\r\nItem Level: 80\r\n--------\r\nAdds 20 to 30 Physical Damage\r\n";
    const both = (eclipse: boolean) => {
      const own = xml.replace(
        /<SkillSet[\s\S]*<\/SkillSet>/,
        `<SkillSet id="1">${gem("Blade of Night", "BladeOfNight")}${eclipse ? gem("Eclipse", "Eclipse") : ""}</SkillSet>`,
      );
      const o = pob.ask({
        do: "open",
        xml: own,
        worn: [{ slot: "Set I main hand", text: dagger }],
        enemy: "Pinnacle",
      });
      const s = named(o.skills, "Blade of Night");
      const [dmg, other] = pob.ask({
        do: "lines",
        group: s.group,
        active: s.active,
        list: [
          "20% increased Damage with Ambushing Skills",
          "10% increased Movement Speed while in Stealth",
        ],
      }) as number[];
      return { ambush: o.ambush, own: s.own, dmg, other };
    };
    const without = both(false);
    const withIt = both(true);
    expect(without).toMatchObject({ ambush: false, dmg: 0 });
    expect(withIt).toMatchObject({ ambush: true, other: 0 });
    expect(withIt.dmg).toBeGreaterThan(0.02);
    expect(withIt.own).toBeGreaterThan(without.own * 1.05);
  });

  it("knows every mod the page asks about", () => {
    const { skills } = open(read("pob-mixed.xml"));
    const style = (way: string, melee = false) =>
      ({ way, melee, hits: ["Lightning"] }) as unknown as PlayStyle;
    const ask = (s: EngineSkill, st: PlayStyle) =>
      pob.ask({
        do: "lines",
        group: s.group,
        active: s.active,
        list: linesFor(st).map((l) => l.line),
      });
    const spark = ask(named(skills, "Spark"), style("spell"));
    expect(spark.every((n) => typeof n === "number" && n > 0)).toBe(true);
    const sniper = ask(named(skills, "Skeletal Sniper"), style("minion"));
    expect(sniper.every((n) => typeof n === "number")).toBe(true);
    expect(Math.max(...(sniper as number[]))).toBeGreaterThan(0.1);
    for (const melee of [true, false])
      expect(
        ask(named(skills, "Spark"), style("attack", melee)).every(
          (n) => typeof n === "number",
        ),
      ).toBe(true);
    expect(
      pob.ask({
        do: "lines",
        group: named(skills, "Spark").group,
        active: named(skills, "Spark").active,
        list: ["Makes the moon wobble"],
      }),
    ).toEqual([false]);
  });

  it("counts every line of a mod, for damage and for staying alive", () => {
    const { skills } = open(read("pob-mixed.xml"));
    const { group, active } = named(skills, "Spark");
    const at = { group, active };
    const RES = "+11% to all Elemental Resistances";
    const LIFE = "10% increased maximum Life";
    const [res, life, two, part] = pob.ask({
      do: "linesGuard",
      ...at,
      list: [RES, LIFE, `${RES}\n${LIFE}`, `${LIFE}\nMakes the moon wobble`],
    }) as number[];
    expect(life).toBeGreaterThan(0);
    expect(two).toBeGreaterThan(Math.max(res, life));
    expect(part).toBeCloseTo(life, 9);
    // and it is gone again afterwards
    expect(pob.ask({ do: "linesGuard", ...at, list: [LIFE] })[0]).toBeCloseTo(
      life,
      9,
    );
  });

  it("says what a change does to mana, life and speed", () => {
    const { skills } = open(read("pob-mixed.xml"));
    const { group, active } = named(skills, "Spark");
    const at = { group, active };
    const [was, mana, regen, off, none] = pob.ask({
      do: "vitals",
      ...at,
      list: [
        {},
        { line: "+100 to maximum Mana" },
        { line: "50% increased Mana Regeneration Rate" },
        {},
        { line: "Makes the moon wobble" },
      ],
    }) as EngineVitals[];
    expect(was.mana).toBeGreaterThan(0);
    expect(was.cost).toBeGreaterThan(0);
    expect(mana.mana).toBeGreaterThan(was.mana + 99);
    expect(regen.manaRegen).toBeGreaterThan(was.manaRegen);
    expect(regen.mana).toBe(was.mana);
    // and it is gone again afterwards
    expect(off).toEqual(was);
    expect(none).toBe(false);
  });

  it("puts one rune over another, and takes one out", () => {
    const { skills } = open(
      xmlOf(read("pob-import.txt")).replaceAll("Rune: None", "Rune: Iron Rune"),
    );
    const { group, active } = named(skills, "Shadow Assault");
    const at = { group, active };
    const slots = ["Helmet", "Body armour", "Gloves", "Boots"];
    const all = pob.ask({ do: "inside", ...at, list: slots });
    const i = all.findIndex((r) => r.some((x) => x !== "None"));
    expect(i).toBeGreaterThanOrEqual(0);
    const [slot, runes] = [slots[i], all[i]];
    const n = runes.findIndex((x) => x !== "None");
    const [same, gone, life, past] = pob.ask({
      do: "runesGuard",
      ...at,
      list: [
        { slot, rune: runes[n], at: n + 1 },
        { slot, rune: "None", at: n + 1 },
        { slot, rune: "Perfect Body Rune", at: n + 1 },
        { slot, rune: "Body Rune", at: 9 },
      ],
    });
    expect(same).toBeCloseTo(0, 9);
    expect(life).toBeGreaterThan(gone as number);
    expect(past).toBe(false);
    expect(pob.ask({ do: "inside", ...at, list: slots })).toEqual(all);
  });

  it("counts the damage along with what kills you, and says the same", () => {
    const list = [
      [
        {
          slot: "Left ring",
          text: ring("Adds 5 to 30 Cold Damage to Attacks"),
        },
      ],
      [{ slot: "Left ring", text: ring("+30 to maximum Life") }],
      [{ slot: "Gloves", text: null }],
    ];
    const fresh = () => {
      const { skills } = open(xmlOf(read("pob-import.txt")));
      const { group, active } = named(skills, "Shadow Assault");
      return { group, active };
    };
    const plain = pob.ask({ do: "compare", ...fresh(), list }) as number[];
    const at = fresh();
    const guard = pob.ask({ do: "guard", ...at, list }) as number[];
    const after = pob.ask({ do: "compare", ...at, list }) as number[];
    after.forEach((n, i) => expect(n).toBeCloseTo(plain[i], 9));
    expect(guard).not.toEqual(after);
  });

  it("tries several changes on top of each other", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const { group, active } = named(skills, "Shadow Assault");
    const at = { group, active };
    const cold: EngineChange = [
      "wear",
      { slot: "Left ring", text: ring("Adds 20 to 30 Cold Damage to Attacks") },
    ];
    const rune: EngineChange = [
      "rune",
      { slot: "Helmet", rune: "Perfect Body Rune", more: true },
    ];
    const point: EngineChange = ["instil", "Defiance"];
    const none: EngineChange = ["instil", "No such point"];
    const [nothing, a, b, c, all, broken] = pob.ask({
      do: "togetherGuard",
      ...at,
      list: [[], [cold], [rune], [point], [rune, cold, point], [rune, none]],
    }) as number[];
    expect(nothing).toBe(0);
    expect(b).toBeGreaterThan(0);
    expect(c).toBeGreaterThan(0);
    expect(all).toBeGreaterThan(a + b);
    expect(broken).toBe(false);
    const [wear] = pob.ask({ do: "compare", ...at, list: [[cold[1]]] });
    const [same, as] = pob.ask({ do: "together", ...at, list: [[cold], []] });
    expect(same).toBeCloseTo(wear as number, 9);
    expect(as).toBe(0);
  });

  it("instils another passive point in the amulet", () => {
    const { skills } = open(xmlOf(read("pob-import.txt")));
    const { group, active } = named(skills, "Shadow Assault");
    const at = { group, active };
    const list = ["", "Defiance", "No such point"];
    const was = pob.ask({ do: "inside", ...at, list: ["Amulet"] });
    const [, point, none] = pob.ask({ do: "instilGuard", ...at, list });
    expect(point).toBeGreaterThan(0);
    expect(none).toBe(false);
    // and yours is on it again afterwards
    expect(pob.ask({ do: "inside", ...at, list: ["Amulet"] })).toEqual(was);
    expect(pob.ask({ do: "compare", ...at, list: [[]] })).toEqual([0]);
  });

  describe("gems and passive points", () => {
    const data = openTree(
      JSON.parse(read("../../public/data/gloam/passive-tree.json")) as RawTree,
    );
    const eclipsed = xmlOf(read("pob-import.txt"));
    // the known numbers are of attacks that don't ambush
    const bare = eclipsed.replace(/<Gem [^>]*nameSpec="Eclipse"[^>]*>/, (gem) =>
      gem.replace('enabled="true"', 'enabled="false"'),
    );
    // the 60 points around the start, the last ten for weapon set I
    const near = [startOf(data, "Shadow")!];
    for (const id of near) {
      if (near.length > 70) break;
      for (const to of data.next.get(id) ?? []) {
        const n = data.nodes.get(to)!;
        if (!near.includes(to) && !n.ascendancy && n.kind !== "s")
          near.push(to);
      }
    }
    const ids = near.slice(1, 61);
    const tree = ids.map((id, i): [number, number] => [id, i < 50 ? 0 : 1]);
    const full = bare
      .replace(/nodes="5162,44683"/, `nodes="5162,44683,${ids.join(",")}"`)
      .replace(
        /(<Spec [^>]*>)/,
        `$1<WeaponSet1 nodes="${ids.slice(50).join(",")}"/>`,
      );
    const start = (
      xml: string,
      points?: Array<[number, number]>,
      cls = 4,
      name = "Shadow Assault",
    ): EngineSkill =>
      named(
        pob.ask({
          do: "open",
          xml,
          worn: [],
          enemy: "Pinnacle",
          tree: points,
          class: cls,
        }).skills,
        name,
      );
    const BASE = 241.7247305302;

    it("counts Execute for the last 35% of an enemy's life", () => {
      const swap = (states: string[]) => {
        const { skills } = pob.ask({
          ...{ do: "open", xml: full, worn: [], enemy: "Pinnacle", states },
        });
        const s = named(skills, "Shadow Assault");
        const at = { group: s.group, active: s.active };
        const [more] = pob.ask({
          ...{ do: "gems", ...at, list: [{ on: "Execute III" }] },
        });
        return { own: s.own, more: more as number };
      };
      const low = swap(["conditionEnemyLowLife"]);
      const all = swap([]);
      // here the enemy is on low life all the time
      expect(low.more).toBeGreaterThan(0.29);
      const before = 0.65 / all.own + 0.35 / low.own;
      const after = 0.65 / all.own + 0.35 / (low.own * (1 + low.more));
      expect(all.more).toBeCloseTo(before / after - 1, 6);
      expect(all.more).toBeGreaterThan(0.08);
    });
    it("changes them as the real Path of Building does", () => {
      const s = start(full);
      expect(s.own).toBeCloseTo(BASE, 6);
      expect(s.supports).toEqual(["Rapid Attacks I", "Lightning Attunement"]);
      const at = { group: s.group, active: s.active };
      const gems = pob.ask({
        do: "gems",
        ...at,
        list: [
          { on: "Rapid Attacks II" },
          { off: "Rapid Attacks I" },
          { on: "Shadow Assault", level: 19 },
          { on: "No such gem" },
          { off: "Not in there" },
        ],
      });
      // 20% quality on the gem lasts its shades longer, and no more than that
      expect(
        pob.ask({
          do: "gems",
          ...at,
          list: [
            { on: "Shadow Assault", quality: 20 },
            { on: "Not in there", quality: 20 },
          ],
        }),
      ).toEqual([0, false]);
      // damage of the same build with the change made in it
      expect(gems.slice(0, 3)).toEqual(
        [250.4198647219, 215.639327955, 256.4167695312].map((n) =>
          expect.closeTo(n / BASE - 1, 8),
        ),
      );
      expect(gems.slice(3)).toEqual([false, false]);
      const [less, none] = pob.ask({
        do: "points",
        ...at,
        list: [{ off: [47, 48, 52].map((i) => ids[i]) }, {}],
      });
      expect(less).toBeCloseTo(214.0103139254 / BASE - 1, 8);
      expect(none).toBe(0);
    });

    it("counts the dash of every Shade for an ambushing Shadow Assault", () => {
      const opened = (shades?: number) =>
        pob.ask({
          do: "open",
          xml: eclipsed,
          worn: [],
          enemy: "Pinnacle",
          tree,
          class: 4,
          shades,
        });
      const does = (shades?: number) =>
        named(opened(shades).skills, "Shadow Assault").own;
      const all = opened().skills;
      const strike = named(all, "Shadow Assault");
      const dash = named(all, "Shade Dash");
      // the Shade it makes dashes even when you count none beside the enemy
      const one = does(1);
      expect(does(0)).toBeCloseTo(one, 6);
      // with both daggers, and as often as a Shade is done with its last dash
      const each = dash.hit * 2 * Math.min(dash.speed, strike.speed);
      expect(does(2) - one).toBeCloseTo(each, 4);
      expect(does() - one).toBeCloseTo(each * 2, 4);
      expect(one).toBeGreaterThan(each * 1.2);
      // what only Shades have counts for the dashes alone
      const [ticked, every] = pob.ask({
        do: "lines",
        group: strike.group,
        active: strike.active,
        list: ["50% increased damage with Shades", "50% increased Damage"],
      }) as number[];
      expect(ticked).toBeGreaterThan(0.1);
      expect(ticked).toBeLessThan(every);
    });

    it("says with Eclipse what Path of Building says from stealth", () => {
      // Whirling Blades is no melee attack, so no Shade repeats it
      const stab = (xml: string) => start(xml, tree, 4, "Whirling Blades");
      const base = stab(bare).own;
      const on = (xml: string) => stab(xml).own;
      const ticked = bare.replace(
        /<ConfigSet [^>]*[^/]>/,
        '$&<Input name="conditionInStealth" boolean="true"/>',
      );
      expect(ticked).not.toBe(bare);
      expect(bare).not.toBe(eclipsed);
      expect(on(ticked)).toBeGreaterThan(base * 1.1);
      // and 2% more a point of Darkness, which it leaves out: 30 to begin with
      const plain = stab(ticked);
      const [by60, by80, by65] = (
        pob.ask({
          do: "lines",
          group: plain.group,
          active: plain.active,
          list: ["60% more Damage", "80% more Damage", "65% more Damage"],
        }) as number[]
      ).map((n) => 1 + n);
      expect(on(eclipsed) / plain.own).toBeCloseTo(by60, 4);

      const blade = eclipsed
        .replace(/SkillGemShadowAssault/g, "SkillGemBladeOfNight")
        .replace(/ShadowAssault/g, "BladeOfNight")
        .replace(/Shadow Assault/g, "Blade of Night");
      const opened = (shades?: number) =>
        pob.ask({
          do: "open",
          xml: blade,
          worn: [],
          enemy: "Pinnacle",
          tree,
          class: 4,
          shades,
        });
      const does = (shades?: number) =>
        named(opened(shades).skills, "Blade of Night").own;
      // each Shade by the enemy repeats a melee attack for half the damage
      expect(does(1) / does(0)).toBeCloseTo(1.5, 4);
      expect(does() / does(0)).toBeCloseTo(2.5, 4);
      expect(opened(1).shades).toBe(3);
      // what only they have counts for their part of it: 1.5 of 2.5, or none
      const half = (shades?: number) => {
        const s = named(opened(shades).skills, "Blade of Night");
        const [ticked, all] = pob.ask({
          do: "lines",
          group: s.group,
          active: s.active,
          list: ["50% increased damage with Shades", "50% increased Damage"],
        }) as number[];
        return ticked / all;
      };
      expect(half(0)).toBe(0);
      expect(half()).toBeCloseTo(1.5 / 2.5, 3);

      const s = stab(eclipsed);
      const at = { group: s.group, active: s.active };
      const [dark, counts, chaos] = pob.ask({
        do: "lines",
        ...at,
        list: [
          "+10 to Maximum Darkness",
          "Skills that consume Darkness count as consuming 8% increased amount of Darkness",
          "1% Increased Chaos Damage per Darkness spent in the last 8 seconds up to 30%",
        ],
      });
      expect(dark).toBeCloseTo(by80 / by60 - 1, 4);
      expect(counts).toBeCloseTo(by65 / by60 - 1, 4);
      expect(chaos).not.toBe(false);
      // leaving Eclipse out takes all of it along, and it is back after
      const [off] = pob.ask({ do: "without", ...at, list: [["Eclipse"]] });
      expect(off && off.more).toBeCloseTo(base / on(eclipsed) - 1, 3);
      expect(stab(eclipsed).own).toBeCloseTo(s.own, 6);
    });

    it("reads the lines of daggers and passives that it can't by itself", () => {
      const dagger = (slot: string, base: string, built: string) => ({
        slot: `Set I ${slot} hand`,
        text: `Item Class: Daggers\r\nRarity: Rare\r\nGale Thorn\r\n${base}\r\n--------\r\nPhysical Damage: 26-39\r\nCritical Hit Chance: 15.00%\r\nAttacks per Second: 1.80\r\n--------\r\nItem Level: 80\r\n--------\r\n${built}${built ? " (implicit)\r\n--------\r\n" : ""}+20 to Dexterity\r\n`,
      });
      const LUNARIS = "Ambushing Strikes are Lunaris Boosted";
      const BLOOD =
        "Ambushing Hits with this Weapon inflict Corrupted Blood on\r\nHit equal to 30% of Damage dealt";
      const hiding = eclipsed
        .replace(/SkillGemWhirlingBlades/g, "SkillGemShroud")
        .replace(/WhirlingBlades/g, "Shroud")
        .replace(/Whirling Blades/g, "Shroud");
      const wear = (
        main: string,
        off: string,
        list: string[] = [],
        xml = eclipsed,
      ) => {
        const s = named(
          pob.ask({
            do: "open",
            xml,
            worn: [
              dagger("main", "Honed Dagger", main),
              dagger("off", "Honed Dagger", off),
            ],
            enemy: "Pinnacle",
          }).skills,
          "Shadow Assault",
        );
        const at = { group: s.group, active: s.active };
        return { own: s.own, adds: pob.ask({ do: "lines", ...at, list }) };
      };
      const lines = [
        "Empowered Attacks deal 16% increased Damage",
        "Empowered Attacks Gain 16% of Damage as Extra Cold Damage",
        "30% increased Damage against High Alert Enemies",
      ];
      const plain = wear("", "", lines);
      const moon = wear(LUNARIS, "", lines);
      // none of these skills goes into stealth, so nobody is on High Alert
      expect(plain.adds).toEqual([0, 0, 0]);
      expect(moon.adds[2]).toBe(0);
      const all = wear(LUNARIS, "", lines, hiding).adds;
      for (const n of [...moon.adds.slice(0, 2), ...all])
        expect(n).toBeGreaterThan(0.01);
      // one dagger's Corrupted Blood is used up by the other's hits
      const blood = wear("", BLOOD).own / plain.own;
      expect(blood).toBeGreaterThan(1.1);
      expect(blood).toBeLessThan(1.3);
      expect(wear(BLOOD, BLOOD).own).toBeCloseTo(plain.own, 6);
    });

    it("counts a boost that comes every few seconds for its share", () => {
      // a boosted strike turns the enemy's resistance around with this one
      const gems = fs.readFileSync(path.join(__dirname, "pob-import.txt"));
      const xml = xmlOf(gems.toString().trim())
        .replace(/SupportGemLightningInfusion/g, "SupportGemRakiatasFlow")
        .replace(
          /nameSpec="Lightning Attunement"/g,
          `nameSpec="Rakiata's Flow"`,
        )
        .replace(
          /SupportAddedLightningDamagePlayer/g,
          "SupportRakiatasFlowPlayer",
        )
        .replace(/ variantId="AddedLightningDamageSupport"/g, "");
      const { skills } = open(xml);
      const s = skills.find((x) => x.name === "Shadow Assault")!;
      const [call] = pob.ask({
        do: "gems",
        group: s.group,
        active: s.active,
        list: [{ on: "Ancestral Call I" }],
      }) as number[];
      expect(s.supports).toContain("Rakiata's Flow");
      expect(call).toBeGreaterThan(0.01);
      expect(call).toBeLessThan(0.1);
    });
    it("goes by your tree when it moved on since the import", () => {
      expect(start(bare, tree).own).toBeCloseTo(BASE, 6);
      expect(start(full, tree).own).toBeCloseTo(BASE, 6);
      // a tree of another class is left alone
      expect(start(bare, tree, 2).own).toBeCloseTo(105.4468758669, 6);
      const s = start(bare);
      const [on] = pob.ask({
        do: "points",
        group: s.group,
        active: s.active,
        list: [{ on: tree }],
      }) as number[];
      expect(s.own * (1 + on)).toBeCloseTo(BASE, 6);
    });

    it("tries every support that fits and leaves the build as it was", () => {
      const s = start(bare);
      const at = { group: s.group, active: s.active };
      const [list] = pob.ask({ do: "supports", ...at, list: [null] });
      // in parts it finds the same ones
      const parts = [0, 1].flatMap((n) =>
        pob.ask({ do: "supports", ...at, list: [{ at: n, of: 2 }] }),
      );
      expect(parts.every((p) => p.length < list.length)).toBe(true);
      const names = (l: typeof list) => l.map((x) => x.name).sort();
      expect(names(parts.flat())).toEqual(names(list));
      const conc = list.find((x) => x.name === "Concentrated Area")!;
      expect(conc.more).toBeGreaterThan(0.2);
      expect(list.map((x) => x.name)).not.toContain("Rapid Attacks I");
      expect(list.find((x) => x.name === "Garukhan's Resolve")).toMatchObject({
        lineage: true,
      });
      expect(
        pob.ask({ do: "gems", ...at, list: [{ on: "Concentrated Area" }, {}] }),
      ).toEqual([conc.more, 0]);
    });
  });
});
