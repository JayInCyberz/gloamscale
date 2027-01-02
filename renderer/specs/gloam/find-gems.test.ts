import { describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/config";
import { collect, prepare, search } from "@/web/gloam/find";
import { gemHits, passiveHits, uniqueSays } from "@/web/gloam/find-gems";
import type { TreeData } from "@/web/gloam/tree";

const cfg = defaultGloam();
cfg.level = 85;
cfg.character = {
  level: 85,
  skills: [
    {
      ...{ name: "Shadow Assault", level: 14, quality: 0, sets: [] },
      supports: ["Close Combat II"],
    },
  ],
} as never;
const point = (id: number, name: string, kind: string, ascendancy?: string) =>
  [id, { id, name, kind, ascendancy, stats: ["10% more"] }] as const;
const tree = {
  nodes: new Map([
    point(1, "Resolute Technique", "k"),
    point(2, "Shadow Dancing", "n", "Assassin"),
    point(3, "Dexterity", "a"),
  ]),
} as unknown as TreeData;
const belt = {
  ...{ name: "Headhunter", base: "Heavy Belt", kind: "Belt", level: 50 },
  ...{ implicits: ["(20-30)% increased Stun Threshold"], varies: false },
  explicits: ["+(40-60) to maximum Life"],
};
const ready = prepare(
  collect({
    cfg,
    prices: [
      { name: "Headhunter", ex: 800, unique: true },
      { name: "Chaos Orb", ex: 20, unique: false, volume: 5 },
    ],
    farms: [],
    mine: [],
    fmtEx: (ex) => `${ex} ex`,
    uniques: new Map([
      ["Headhunter", { says: uniqueSays(belt), fixed: true }],
      ["Mageblood", { says: ["Utility Belt."], fixed: false }],
    ]),
    more: [
      ...gemHits(
        cfg,
        () => 2,
        (ex) => `${ex} ex`,
      ),
      ...passiveHits(tree, [2]),
    ],
  }),
);
const first = (q: string) => search(ready, q)[0];

describe("gems, passives and uniques in the search", () => {
  it("says what a skill does, what quality adds and where it comes from", () => {
    const hit = first("blade of night");
    expect(hit.kind).toBe("Gem");
    expect(hit.lines.join(" ")).toMatch(
      /At 20% quality, on top: Gains 20% of damage as Chaos damage\. Cut it from an Uncut Skill Gem \(Level \d+\), about 2 ex/,
    );
    expect(first("shadow assault").lines.at(-1)).toBe(
      "Yours is level 14 and has Close Combat II on it.",
    );
  });
  it("says where a support is, and what it is cut from", () => {
    const { lines, value } = first("close combat ii");
    expect(value).toBe("yours");
    expect(lines.join(" ")).toMatch(
      /You have it on Shadow Assault\. Cut from an Uncut Support Gem/,
    );
  });
  it("finds keystones and ascendancy points, not the small ones", () => {
    expect(first("shadow dancing")).toMatchObject({
      kind: "Passive",
      value: "yours",
      to: { tab: "tree" },
    });
    expect(search(ready, "dexterity").some((h) => h.kind === "Passive")).toBe(
      false,
    );
  });
  it("tells a unique's stats before its price", () => {
    expect(first("headhunter")).toMatchObject({ wear: "Headhunter", ex: 800 });
    expect(first("headhunter").lines.slice(0, 2)).toEqual([
      "Heavy Belt, from level 50.",
      "(20-30)% increased Stun Threshold",
    ]);
    // no price, and its stats differ, so it can't be tried on
    expect(first("mageblood").wear).toBeUndefined();
  });
  it("still takes a short word for the currency", () => {
    expect(first("chaos").name).toBe("Chaos Orb");
  });
});
