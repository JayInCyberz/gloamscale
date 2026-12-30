// Path of Building's own engine as the app runs it. The numbers to match were read
// from the unchanged Path of Building PoE2 (commit 1c42e59) for the same build.
import fs from "fs";
import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { type Engine, openEngine, xmlOf } from "../../../main/src/pob/engine";
import type { EngineSkill } from "../../../ipc/engine";
import { linesFor } from "@/web/gloam/what-adds";
import type { PlayStyle } from "@/web/gloam/style";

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
      sets: [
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
    expect(pob.ask({ do: "compare", ...at, sets: [[]] })).toEqual([0]);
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
        sets: [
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

  it("knows every mod the page asks about", () => {
    const { skills } = open(read("pob-mixed.xml"));
    const style = (way: string, melee = false) =>
      ({ way, melee, hits: ["Lightning"] }) as unknown as PlayStyle;
    const ask = (s: EngineSkill, st: PlayStyle) =>
      pob.ask({
        do: "lines",
        group: s.group,
        active: s.active,
        lines: linesFor(st).map((l) => l.line),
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
        lines: ["Makes the moon wobble"],
      }),
    ).toEqual([false]);
  });
});
