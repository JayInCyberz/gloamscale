import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/build";
import type { GloamConfig, TreeSpec } from "@/web/gloam/config";
import {
  feedsOf,
  gearWhy,
  grantedBy,
  layersOf,
  rulesFor,
  sayDamage,
  sayTypes,
  skillsWhy,
  holdsUp,
  supportWhy,
  treeWhy,
  weakTo,
} from "@/web/gloam/explain";
import { KITS } from "@/web/gloam/kit";
import { KEYSTONES, POPUPS, RULES, ruleOf } from "@/web/gloam/mechanics";
import { OFF_META, ordered, othersFor, SHARES } from "@/web/gloam/offmeta";
import { setPieceData } from "@/web/gloam/pieces";
import { rawCodeUrl } from "@/web/gloam/pob";
import { factsOf, styleOf } from "@/web/gloam/style";
import { openTree, type TreeData } from "@/web/gloam/tree";
import { linesFor, THORNS } from "@/web/gloam/what-adds";
import type { WhyData } from "@/web/gloam/why-data";
import type { EngineStats } from "@ipc/engine";
import { init } from "@/assets/data";
import { setupTests } from "../vitest.setup";

const data = (name: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
let why: WhyData;
let tree: TreeData;
beforeAll(async () => {
  setupTests();
  await init("en");
  why = data("why");
  tree = openTree(data("passive-tree"));
  setPieceData(data("pieces"));
});

const build = (...skills: Array<[string, ...string[]]>): GloamConfig => {
  const cfg = defaultGloam();
  cfg.worn = [];
  cfg.character = {
    className: "Shadow",
    ascendancy: "",
    level: 90,
    stats: {},
    skills: skills.map(([name, ...supports]) => ({
      name,
      level: 19,
      quality: 0,
      supports,
    })),
    main: [skills[0][0]],
    unread: [],
    importedAt: 0,
  } as unknown as GloamConfig["character"];
  return cfg;
};
const feeds = (...skills: Array<[string, ...string[]]>) =>
  feedsOf(build(...skills), why);

describe("a build that lives on Thorns", () => {
  it("is told about Thorns and not about its weapon", () => {
    const style = styleOf(defaultGloam());
    const [said, ...rest] = sayDamage(style, THORNS);
    expect(said).toMatch(/^Most of the damage comes from Thorns/);
    expect(rest).toEqual([]);
    const lines = linesFor(style, THORNS).map((l) => l.line);
    expect(lines.some((l) => /to Attacks|Accuracy/.test(l))).toBe(false);
    expect(lines).toContain("18% increased Thorns damage");
  });
});

describe("the rules of the game", () => {
  it("has each once, and every text of the game it points to", () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
    expect(new Set(RULES.map((r) => r.name)).size).toBe(RULES.length);
    for (const r of RULES)
      for (const w of r.words) {
        expect(POPUPS, r.id).toContain(w);
        expect(why.words[w]?.[1], w).toBeTruthy();
      }
  });
  it("explains every keystone of the tree, and no others", () => {
    const names = new Set(
      [...tree.nodes.values()]
        .filter((n) => n.kind === "k" && !n.ascendancy)
        .map((n) => n.name),
    );
    for (const n of names) expect(KEYSTONES[n], n).toBeTruthy();
    for (const n of Object.keys(KEYSTONES)) expect(names, n).toContain(n);
  });
});

describe("why a build works", () => {
  it("tells an attack from a spell from a minion", () => {
    const say = (name: string) => sayDamage(styleOf(build([name])))[0];
    expect(say("Blade of Night")).toMatch(/melee attack.*your weapon/);
    expect(say("Comet")).toMatch(/a spell\..*gem's level/);
    expect(say("Raise Zombie")).toMatch(/a minion skill/);
    expect(say("Shield Wall")).toMatch(/with your shield/);
    // a tamed beast goes by its own name
    expect(say("Companion: Mighty Silverfist")).toMatch(/a minion skill/);
    expect(sayTypes({ Cold: 75, Physical: 23, Fire: 2 })).toBe(
      "Its hits are 75% cold and 23% physical.",
    );
  });
  it("finds the skill that sets up another", () => {
    const [f] = feeds(["Fragmentation Rounds"], ["Permafrost Bolts"]);
    expect(f).toMatchObject({
      what: "Freeze",
      from: ["Permafrost Bolts"],
      to: ["Fragmentation Rounds"],
      rule: "freeze",
    });
  });
  it("says so when the main skill misses its other half", () => {
    const [f] = feeds(["Fragmentation Rounds"], ["Rapid Shot"]);
    expect(f).toMatchObject({ what: "Freeze", from: [], missing: true });
    // of the other skills that would only be noise
    expect(
      feeds(["Rapid Shot"], ["Fragmentation Rounds"]).filter((x) => x.missing),
    ).toEqual([]);
  });
  it("counts a skill that a passive point brings", () => {
    const cfg = build(["Shadow Assault"], ["Eclipse"]);
    const stealth = (granted?: string[]) =>
      feedsOf(cfg, why, granted).find((f) => f.what === "Stealth");
    expect(stealth()?.missing).toBe(true);
    // First Blood
    const spec = { nodes: [19530, 1] } as unknown as TreeSpec;
    const granted = grantedBy(tree, spec);
    expect(granted).toEqual(["Bloodstalker"]);
    expect(stealth(granted)).toMatchObject({ from: ["Bloodstalker"] });
    expect(grantedBy(tree, null)).toEqual([]);
  });
  it("knows what shatters a wall", () => {
    const all = feeds(
      ["Shield Wall"],
      ["Fortifying Cry"],
      ["Permafrost Bolts"],
    );
    expect(all.find((f) => f.what === "The shattering")?.from).toEqual([
      "Fortifying Cry",
    ]);
  });
  it("puts the main skill first and says what supports do", () => {
    const [main, other] = skillsWhy(
      build(["Blade of Night", "Rapid Attacks I"], ["Permafrost Bolts"]),
      why,
    );
    expect(main).toMatchObject({ name: "Blade of Night", main: true });
    expect(main.supports[0].job).toBe("Speed");
    const job = (n: string) => supportWhy(n, why).job;
    expect(job("Heavy Swing")).toBe("Damage");
    expect(job("Corrosion")).toBe("Weakens enemies");
    expect(job("Life Leech III")).toBe("Keeps you alive");
    expect(job("Astral Projection")).toBe("Reach");
    expect(other.main).toBe(false);
    // its only number is a price, so its text comes first
    expect(supportWhy("Second Wind II", why).text).toMatch(
      /^Supports .*extra uses.*40% less/,
    );
    expect(supportWhy("Execute III", why).text).toMatch(
      /^Supported Skills deal 30% more/,
    );
    expect(supportWhy("Oisin's Oath", why).text).toMatch(/Leech Mana/);
    // the size of the shocked ground says nothing of what there is
    expect(supportWhy("Charged Mark", why)).toMatchObject({
      job: "Weakens enemies",
      text: expect.stringMatching(/^Supports Mark Skills.*2\.3 metres/),
    });
    expect(supportWhy("No such support", why).text).toMatch(/no text/);
    expect(supportWhy("No such support", why)).toMatchObject({
      job: "",
      lines: [],
    });
  });
  it("reads the tree: keystones with their reason, and where points go", () => {
    const node = (name: string) =>
      [...tree.nodes.values()].find((n) => n.name === name && !n.ascendancy)!;
    const ci = node("Chaos Inoculation").id;
    const other = [...tree.nodes.values()].filter(
      (n) => n.kind === "n" && !n.ascendancy && /Critical/.test(n.stats?.[0]),
    );
    const w = treeWhy(
      tree,
      {
        classId: 0,
        nodes: [ci, ...other.slice(0, 5).map((n) => n.id)],
        sets: {},
      } as unknown as TreeSpec,
      "Monk",
    );
    expect(w.keystones[0].why).toMatch(/chaos/i);
    expect(w.notables).toHaveLength(5);
    expect(w.themes[0]).toEqual({ name: "Critical hits", points: 5 });
    expect(rulesFor(styleOf(build(["Blade of Night"])), [], w)).toContain("es");
  });
  it("has a rule for every link it makes", () => {
    const style = styleOf(build(["Comet", "Spell Totem"]));
    for (const id of rulesFor(style, [], null))
      expect(ruleOf(id), id).toBeTruthy();
    const all = Object.keys(why.links).map((n): [string] => [n]);
    for (const f of feeds(...all))
      if (f.rule) expect(ruleOf(f.rule), f.what).toBeTruthy();
  });
  it("shows what a unique does, and what the rest have in common", () => {
    const cfg = build(["Comet"]);
    const mod = (key: string) => ({ key, text: key, els: [], value: 1 });
    cfg.worn = [
      { slot: "Belt", name: "Headhunter", rarity: "Unique", mods: [] },
      { slot: "Boots", name: "A", rarity: "Rare", mods: [mod("life")] },
      { slot: "Gloves", name: "B", rarity: "Rare", mods: [mod("life")] },
      { slot: "Helmet", name: "C", rarity: "Rare", mods: [mod("es")] },
    ] as unknown as GloamConfig["worn"];
    const g = gearWhy(cfg);
    expect(g.uniques[0].lines.length).toBeGreaterThan(0);
    expect(g.common.map((c) => [c.name, c.slots])).toEqual([
      ["Life", ["boots", "gloves"]],
    ]);
  });
  it("reads its defences without calling a gap fine", () => {
    const s = {
      life: 1,
      shield: 7000,
      evade: 60,
      deflect: 0,
      phys: 3,
      fire: 75,
      cold: 40,
      lightning: 75,
      chaos: 0,
      maxPhys: 5000,
      maxFire: 20000,
      maxCold: 9000,
      maxLightning: 20000,
      maxChaos: 100,
    } as EngineStats;
    const layers = layersOf(s);
    expect(layers.map((l) => l.name)).toEqual([
      "Pool",
      "Evasion",
      "Resistances",
    ]);
    expect(layers[2].says).toMatch(/40% is under the cap/);
    // chaos can't hurt it, so that isn't the weak spot
    expect(weakTo(s)).toMatch(/physical/);
    for (const l of layers) expect(ruleOf(l.rule), l.name).toBeTruthy();
  });
});

describe("how a planned build holds up", () => {
  const s = {
    life: 1191,
    shield: 58,
    fire: 22,
    cold: -26,
    lightning: 75,
    chaos: 0,
    maxPhys: 1249,
    maxFire: 1542,
    maxCold: 991,
    maxLightning: 1388,
    maxChaos: 1220,
    spiritLeft: -30,
  } as EngineStats;
  it("names what is under the cap and the Spirit it lacks", () => {
    expect(holdsUp(s)).toEqual([
      "It has 1,191 life. Fire at 22% and cold at -26% are under the cap of 75%.",
      "Its buffs ask for 30 more Spirit than it has, so not all of them can be on.",
      "Its weak spot is cold damage: one cold hit of about 991 kills it from full.",
    ]);
  });
  it("says so when the elements are capped", () => {
    const capped = { ...s, fire: 75, cold: 76, spiritLeft: 0, shield: 900 };
    expect(holdsUp(capped)[0]).toBe(
      "It has 1,191 life and 900 energy shield. Fire, cold and lightning are at the cap.",
    );
    expect(holdsUp({ ...s, life: 0 })).toEqual([]);
  });
  it("speaks to you about your own character", () => {
    expect(holdsUp(s, true)).toEqual([
      "You have 1,191 life. Fire at 22% and cold at -26% are under the cap of 75%.",
      "Your buffs ask for 30 more Spirit than you have, so not all of them can be on.",
      "Your weak spot is cold damage: one cold hit of about 991 kills you from full.",
    ]);
  });
});

describe("builds to try", () => {
  it("opens each from a link the app can read", () => {
    expect(new Set(OFF_META.map((b) => b.id)).size).toBe(OFF_META.length);
    for (const b of OFF_META) {
      expect(rawCodeUrl(b.link), b.id).toBeTruthy();
      expect(KITS[b.className].ascendancies, b.id).toContain(b.ascendancy);
      expect(SHARES[b.ascendancy], b.id).toBeLessThan(10);
      expect(factsOf(b.main), b.id).toBeTruthy();
    }
  });
  it("puts your own class first", () => {
    expect(ordered(OFF_META, "Shadow")[0].className).toBe("Shadow");
  });
  it("tries only skills the weapon can carry", () => {
    const cfg = build(["Blade of Night"], ["Viper Strike"]);
    const names = othersFor(cfg, styleOf(cfg), why.gems);
    expect(names).toContain("Whirling Blades");
    expect(names).not.toContain("Viper Strike");
    expect(names).not.toContain("Rapid Shot");
    expect(names).not.toContain("Comet");
    // only an item gives these
    expect(names).not.toContain("Thunderous Impact");
    expect(names).not.toContain("Dagger Stab");
    const spells = build(["Comet"]);
    expect(othersFor(spells, styleOf(spells), why.gems)).toContain("Ice Nova");
    const zombies = build(["Raise Zombie"]);
    expect(othersFor(zombies, styleOf(zombies), why.gems)).toEqual([]);
  });
});
