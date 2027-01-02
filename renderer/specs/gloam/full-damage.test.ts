import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mainSkill } from "@/web/gloam/style";
import { defaultGloam, type GloamConfig } from "@/web/gloam/config";
import {
  buildOf,
  engine,
  fullOf,
  lineAdds,
  minionsOf,
  pickSkill,
  otherGain,
  otherStrong,
  strongerThan,
  setSend,
  skillsOf,
  supportsFor,
  totalOf,
  secondShare,
  toSwap,
} from "@/web/gloam/full-damage";
import type {
  DamageAnswer,
  DamageAsk,
  EngineSkill,
  EngineStats,
} from "@ipc/engine";

const skill = (name: string, more: Partial<EngineSkill>): EngineSkill => ({
  name,
  group: 1,
  active: 1,
  set: 1,
  own: 0,
  minion: 0,
  count: 0,
  limit: 0,
  hit: 0,
  hits: 0,
  speed: 0,
  cooldown: 0,
  crit: 0,
  bonus: 0,
  chance: 100,
  dots: {},
  types: {},
  supports: [],
  ...more,
});
const skills = [
  skill("Spark", { own: 100 }),
  skill("Bolt", { own: 60, group: 2, set: 2 }),
  skill("Skeletal Sniper Minion", { minion: 30, count: 1, group: 3 }),
];
let cfg: GloamConfig;
let asked: DamageAsk[];
beforeEach(() => {
  vi.useFakeTimers();
  cfg = defaultGloam();
  cfg.character = { code: "abc" } as GloamConfig["character"];
  cfg.worn = [];
  asked = [];
  setSend((a) => {
    asked.push(a);
    return Promise.resolve<DamageAnswer>({
      ok: true,
      opened: { skills, unread: [], level: 90, stats: {} as EngineStats },
      said: a.ask?.list.map((l, i) => (l === "odd" ? false : 0.1 * (i + 1))),
    });
  });
});
afterEach(() => vi.useRealTimers());
const wait = () => vi.advanceTimersByTimeAsync(200);
const on = (slot: string) => [{ slot, text: `a ${slot}` }];

describe("the order of the questions", () => {
  it("answers quick ones before the long search for supports", async () => {
    skillsOf(cfg);
    await wait();
    asked = [];
    supportsFor(cfg, skills[0]);
    supportsFor(cfg, skills[1]);
    lineAdds(cfg, skills[0], "one");
    lineAdds(cfg, skills[0], "two");
    await wait();
    // five parts for each of the two skills
    expect(asked.map((a) => a.ask?.do)).toEqual([
      "lines",
      ...Array(10).fill("supports"),
    ]);
    expect(asked[2].ask!.list).toEqual([{ at: 1, of: 5 }]);
    expect(asked[0].ask!.list).toEqual(["one", "two"]);
  });
});

describe("the damage of your whole build", () => {
  it("is unknown at first, then answered, and asked once", async () => {
    expect(skillsOf(cfg)).toBeUndefined();
    await wait();
    expect(skillsOf(cfg)?.skills).toHaveLength(3);
    const full = fullOf(cfg);
    expect(full(on("Helmet"))).toBeUndefined();
    expect(full(on("Boots"))).toBeUndefined();
    await wait();
    expect(full(on("Helmet"))).toBeCloseTo(0.1);
    expect(full(on("Boots"))).toBeCloseTo(0.2);
    expect(asked.filter((a) => a.ask)).toHaveLength(1);
    await wait();
    expect(asked).toHaveLength(2);
  });

  it("goes by the skill you use with the second weapons for those", async () => {
    skillsOf(cfg);
    await wait();
    fullOf(cfg)(on("Set II Weapon"));
    await wait();
    expect(asked.at(-1)!.ask!.group).toBe(2);
  });

  it("words go by the same skill as the numbers, once they are known", async () => {
    const gem = (name: string, supports: number) => ({
      name,
      level: 19,
      supports: Array(supports).fill("x"),
    });
    cfg.character = {
      code: "two spells",
      skills: [gem("Ice Nova", 5), gem("Spark", 2)],
      stats: {},
      main: [],
    } as never as GloamConfig["character"];
    expect(mainSkill(cfg)).toBe("Ice Nova");
    skillsOf(cfg);
    await wait();
    expect(mainSkill(cfg)).toBe("Spark");
    // but what you or the build say comes first
    cfg.character = { ...cfg.character!, main: ["Ice Nova"] };
    expect(mainSkill(cfg)).toBe("Ice Nova");
  });

  it("goes by the skill itself, not by a finishing blow of its gem", () => {
    const one = skill("Shadow Assault", { gem: "Shadow Assault", own: 105 });
    const end = skill("Shade Dash", {
      gem: "Shadow Assault",
      own: 115,
      once: true,
    });
    expect(pickSkill([end, one], cfg)).toBe(one);
  });

  it("tells what a piece does for your other strong skill", async () => {
    cfg.character = {
      code: "abc",
      skills: [{ name: "Spark" }, { name: "Skeletal Sniper" }],
    } as never as GloamConfig["character"];
    expect(otherGain(cfg, "Helmet", "a hat")).toBeUndefined();
    await wait();
    expect(otherStrong(cfg)?.name).toBe("Skeletal Sniper Minion");
    expect(otherGain(cfg, "Helmet", "a hat")).toBeUndefined();
    await wait();
    expect(asked.at(-1)!.ask!.group).toBe(3);
    expect(otherGain(cfg, "Helmet", "a hat")).toEqual({
      skill: "Skeletal Sniper",
      more: 0.1,
    });
    // the second set is for other skills
    expect(otherGain(cfg, "Set II main hand", "a hat")).toBeUndefined();
    // one you don't have doesn't count
    cfg.character!.skills.pop();
    expect(otherStrong(cfg)).toBeNull();
  });

  it("says when another skill does far more, unless you chose", () => {
    const one = skill("Shadow Assault", { own: 100 });
    const more = skill("Blade of Night", { own: 210 });
    const near = skill("Whirling Blades", { own: 130 });
    const once = skill("Shade Dash", { own: 900, once: true });
    cfg.play = undefined as never;
    expect(strongerThan(one, [near, once, more], cfg)).toEqual({
      skill: more,
      times: 2.1,
    });
    expect(strongerThan(one, [near, once], cfg)).toBeNull();
    cfg.play = { main: "Shadow Assault" } as never;
    expect(strongerThan(one, [more], cfg)).toBeNull();
  });

  it("counts as many minions as you said", () => {
    const sniper = skills[2];
    expect(minionsOf(sniper, cfg)).toBe(1);
    cfg.play = { ...cfg.play, minions: { "Skeletal Sniper": 7 } } as never;
    expect(totalOf(sniper, cfg)).toBe(210);
  });

  it("says so when it doesn't know a mod", async () => {
    skillsOf(cfg);
    await wait();
    lineAdds(cfg, skills[0], "odd");
    await wait();
    expect(lineAdds(cfg, skills[0], "odd")).toBeNull();
  });

  it("sends what you put on after the import, and what you took off", () => {
    cfg.character!.geared = ["Helmet", "Belt"];
    cfg.worn = [
      { slot: "Helmet", text: "new" },
      { slot: "Boots" },
    ] as GloamConfig["worn"];
    expect(buildOf(cfg)!.worn).toEqual([
      { slot: "Helmet", text: "new" },
      { slot: "Belt", text: null },
    ]);
  });

  it("stays quiet a minute after a failure, then tries again", async () => {
    let times = 0;
    setSend(() => {
      times++;
      return Promise.resolve({ ok: false, error: "broken" });
    });
    skillsOf(cfg);
    await wait();
    skillsOf(cfg);
    await wait();
    expect(times).toBe(1);
    expect(engine.error).toBe("broken");
    await vi.advanceTimersByTimeAsync(61_000);
    skillsOf(cfg);
    await wait();
    expect(times).toBe(2);
  });

  it("asks nothing for a character read in before 1.57", async () => {
    delete cfg.character!.code;
    expect(skillsOf(cfg)).toBeUndefined();
    await wait();
    expect(asked).toHaveLength(0);
  });
});

describe("the support to give up for another", () => {
  it("is the one that does least, unless it is there for safety", () => {
    const own = [
      { name: "Heft", more: 0.17 },
      { name: "Culling Strike II", more: 0 },
      { name: "Meat Shield II", more: -0.4 },
    ];
    const skill = { gem: "Raise Zombie" } as never;
    expect(toSwap(cfg, skill, own)?.name).toBe("Culling Strike II");
    expect(toSwap(cfg, skill, own.slice(2))).toBeUndefined();
  });
});

describe("the second weapon set", () => {
  it("counts for as much as its best skill does beside the main one", async () => {
    expect(secondShare(cfg)).toBe(0);
    await wait();
    expect(secondShare(cfg)).toBeCloseTo(0.6);
  });
});
