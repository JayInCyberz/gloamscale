import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { coachFor, FIRST_BLOOD, isEclipse, setsOf } from "@/web/gloam/coach";
import {
  cheapestFix,
  Death,
  patternOf,
  placeName,
  readSummary,
  sayPattern,
} from "@/web/gloam/deaths";
import type { Suggestion } from "@/web/gloam/suggest";
import { picture } from "./png";
import { readSheet } from "../../../main/src/vision/read-sheet";
import { openTess } from "../../../main/src/vision/tess";

const rows = (...lines: string[]) => ({
  rows: [],
  words: lines.flatMap((t, y) =>
    t.split(" ").map((text, x) => ({
      text,
      x0: x * 100,
      x1: x * 100 + 90,
      y0: y * 40,
      y1: y * 40 + 24,
    })),
  ),
});
const death = (more: Partial<Death>): Death => ({
  id: String(Math.random()),
  at: 0,
  char: "a",
  level: 74,
  zone: "",
  area: null,
  took: {},
  kept: {},
  kind: null,
  seconds: null,
  hits: null,
  who: "",
  res: {},
  ...more,
});

describe("the game's Death Summary", () => {
  it("reads the total, the types and what was kept off", () => {
    const got = readSummary(
      rows(
        "Death Summary",
        "Taken 1,592 Damage In 0.4 Seconds",
        "Physical 293 12% mitigated",
        "Cold 1,299 2% mitigated",
        "Hits Taken 2",
      ),
    );
    expect(got).toEqual({
      total: 1592,
      seconds: 0.4,
      hits: 2,
      took: { physical: 293, cold: 1299 },
      kept: { physical: 12, cold: 2 },
      sure: true,
    });
  });
  it("reads numbers that stand under the names", () => {
    const got = readSummary(
      rows("Taken 592 Damage In 0.4 Seconds", "Physical Cold", "293 299"),
    );
    expect(got).toMatchObject({
      took: { physical: 293, cold: 299 },
      sure: true,
    });
  });
  it("leaves the time out when its point was lost", () => {
    const secs = (t: string) =>
      readSummary(rows(`Taken 592 Damage In ${t} Seconds`))!.seconds;
    expect(secs("14.4")).toBe(14.4);
    expect(secs("0,4")).toBe(0.4);
    expect(secs("04")).toBe(0.4);
    expect(secs("144")).toBeNull();
  });
  it("isn't sure when the parts don't add up", () => {
    const got = readSummary(
      rows("Taken 592 Damage In 0.4 Seconds", "Cold 299"),
    );
    expect(got!.sure).toBe(false);
  });
  it("reads it off a drawn screen", async () => {
    const tess = await openTess(path.join(__dirname, "../../../main/ocr"));
    const seen = readSheet(picture("death-1080.png"), tess, true);
    expect(readSummary(seen)).toMatchObject({
      total: 1592,
      seconds: 0.4,
      hits: 2,
      took: { physical: 293, cold: 1299 },
      kept: { physical: 12, cold: 2 },
      sure: true,
    });
  }, 60_000);
  it("takes nothing else for one", () => {
    expect(readSummary(rows("Cold Resistance 31%", "Life 1,200"))).toBeNull();
  });
});

describe("the pattern", () => {
  const cold = (n = 100, more = {}) => death({ took: { cold: n }, ...more });
  it("counts each death the same, however big the hit was", () => {
    const p = patternOf([
      cold(),
      cold(),
      cold(),
      death({ took: { fire: 90000 } }),
      death({}),
    ])!;
    expect(p).toMatchObject({ kind: "cold", times: 3, known: 4, all: 5 });
    expect(sayPattern(p)).toBe(
      "Cold did the most damage in 3 of your last 4 deaths.",
    );
  });
  it("doesn't call one or two deaths a pattern", () => {
    expect(sayPattern(patternOf([cold()])!)).toMatch(/One death is no pattern/);
    expect(sayPattern(patternOf([cold(), cold()])!)).toMatch(/no pattern yet/);
  });
  it("says when nothing stands out, or nothing is known", () => {
    const mixed = (["fire", "cold", "chaos"] as const).map((kind) =>
      death({ kind }),
    );
    expect(sayPattern(patternOf(mixed)!)).toMatch(/No single type/);
    expect(patternOf([death({})])).toBeNull();
  });
});

describe("the cheapest fix", () => {
  const res = { cold: 2, chaos: -15, fire: 75, lightning: 60 };
  const rune = {
    title: "Socket a Glacial Rune in your boots",
    buy: "Glacial Rune",
    gains: [{ el: "cold", from: 2, to: 14 }],
  } as unknown as Suggestion;
  const price = (n: string) => (n === "Glacial Rune" ? 1.2 : null);
  const offer = { name: "Rune Coil", slot: "Left ring", ex: 3, to: 40 };

  it("picks the lowest price that is felt", () => {
    const f = cheapestFix("cold", null, { res }, [rune], [offer], price);
    expect(f).toMatchObject({ title: rune.title, ex: 1.2 });
    expect(f.why).toContain("from 2% to 14%, so cold hits do about 12% less");
    const tiny = { ...offer, ex: 0.1, to: 4 };
    expect(
      cheapestFix("cold", null, { res }, [], [offer, tiny], price).ex,
    ).toBe(3);
  });
  it("sends you to a search when it knows no price", () => {
    expect(cheapestFix("chaos", null, { res }, [], [], price)).toMatchObject({
      ex: null,
      action: "search",
    });
  });
  it("doesn't sell you a resistance that is full or can't help", () => {
    expect(cheapestFix("fire", null, { res }, [], [], price).title).toMatch(
      /is full/,
    );
    expect(cheapestFix("physical", null, { res }, [], [], price).why).toMatch(
      /no resistance works/,
    );
  });
});

it("names maps the way the log does", () => {
  expect(placeName({ zone: "mapcrypt", area: 79 })).toBe("Crypt map, level 79");
  expect(placeName({ zone: "g1_4", area: 5 })).toBe("Area, level 5");
  expect(placeName({ zone: "", area: null })).toBe("");
});

describe("how to play", () => {
  const skill = (name: string, sets = [1, 2, 3]) => ({
    name,
    level: 15,
    quality: 0,
    supports: [],
    sets,
  });
  const withSkills = (
    skills: ReturnType<typeof skill>[],
    ascendancy = "Assassin",
  ) => {
    const cfg = defaultGloam();
    cfg.character = {
      importedAt: 0,
      level: 74,
      className: "Shadow",
      ascendancy,
      stats: {},
      skills,
      unread: [],
    };
    return cfg;
  };
  it("marks the skills you don't have", () => {
    const c = coachFor(
      withSkills([skill("Eclipse"), skill("Shadow Assault")]),
    )!;
    const missing = [...c.maps, ...c.bosses]
      .filter((s) => s.missing)
      .map((s) => s.skill);
    expect(new Set(missing)).toEqual(
      new Set(["Shroud", "Blade of Night", "Ethereal Knives"]),
    );
    expect(c.swap.title).toBe("Stay on set I for now");
  });
  it("uses Winter's Bite when it is in set II", () => {
    const cfg = withSkills([skill("Eclipse"), skill("Ethereal Knives", [2])]);
    expect(coachFor(cfg)!.bosses[2].skill).toBe("Ethereal Knives");
    cfg.worn = [{ slot: "Set II main hand", name: "Winter's Bite", mods: [] }];
    expect(coachFor(cfg)!.bosses[2].skill).toBe("Winter's Bite");
  });
  it("goes by your cold resistance and leaves out what doesn't differ", () => {
    const cfg = withSkills([skill("Eclipse")]);
    const freeze = () =>
      coachFor(cfg)!.mistakes.find((m) => /freeze/.test(m.text))?.why;
    expect(freeze()).toMatch(/^With low cold resistance/);
    cfg.res.cold = -26;
    expect(freeze()).toMatch(/^Your cold resistance is -26%/);
    cfg.res.cold = 75;
    expect(freeze()).toBeUndefined();
    const sets = () =>
      coachFor(cfg)!.differ.find((d) => d.what === "Weapon set");
    expect(sets()).toBeUndefined();
    cfg.character!.skills.push(skill("Ethereal Knives", [2]));
    expect(sets()!.bosses).toBe("Set II for the knives, by itself");
  });
  it("marks Bloodstalker until your tree has First Blood", () => {
    const cfg = withSkills([skill("Eclipse")]);
    const blood = () =>
      coachFor(cfg)!.maps.find((s) => s.skill === "Bloodstalker")!.missing;
    expect(blood()).toBeUndefined();
    const spec = {
      title: "Mine",
      version: "1_0",
      classId: 4,
      ascendancy: "Shadow1",
      nodes: [1],
      sets: {},
      attrs: {},
    };
    cfg.myTree = { spec, at: 0 };
    expect(blood()).toBe(
      "Take the ascendancy point First Blood, which grants it.",
    );
    spec.nodes.push(FIRST_BLOOD);
    expect(blood()).toBeUndefined();
    const tree = JSON.parse(
      readFileSync("public/data/gloam/passive-tree.json", "utf8"),
    ) as { nodes: Array<{ i: number; n: string }> };
    expect(tree.nodes.find((n) => n.i === FIRST_BLOOD)?.n).toBe("First Blood");
  });
  it("marks Whirling Blades for the Winter's Bite opener", () => {
    const cfg = withSkills([skill("Eclipse")]);
    cfg.worn = [{ slot: "Set II main hand", name: "Winter's Bite", mods: [] }];
    const step = coachFor(cfg)!.bosses.find(
      (s) => s.skill === "Whirling Blades",
    )!;
    expect(step.missing).toBe("Cut it from an uncut skill gem.");
  });
  it("has nothing to say about other builds", () => {
    expect(isEclipse(withSkills([skill("Eclipse")], "Infiltrator"))).toBe(
      false,
    );
    expect(coachFor(withSkills([skill("Spark")]))).toBeNull();
  });
  it("sorts skills by weapon set", () => {
    expect(setsOf([skill("A", [1]), skill("B", [2, 3]), skill("C")])).toEqual({
      one: ["A"],
      two: ["B"],
      both: ["C"],
    });
  });
});
