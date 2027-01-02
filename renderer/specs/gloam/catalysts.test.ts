import { beforeEach, describe, expect, it, vi } from "vitest";
import { isRefined, rankCatalysts, rankRefined } from "@/web/gloam/catalysts";
import { defaultGloam } from "@/web/gloam/config";

const said = vi.hoisted(() => ({
  adds: {} as Record<string, [number, number] | null | undefined>,
}));
vi.mock("@/web/gloam/full-damage", () => ({
  skillsOf: () => ({ skills: [{}] }),
  pickSkill: () => ({}),
  catalystAdds: (
    _: unknown,
    __: unknown,
    { slot, name }: { slot: string; name: string },
    kind: string = "catalyse",
  ) => {
    const got = said.adds[`${slot} ${name}`];
    return got === undefined ? 0 : got && got[kind === "catalyse" ? 0 : 1];
  },
}));
const PRICES: Record<string, number> = {
  "Reaver Catalyst": 5,
  "Tul's Catalyst": 1,
  "Flesh Catalyst": 100,
};
const priceOf = (name: string) => PRICES[name] ?? null;
const you = () => {
  const cfg = defaultGloam();
  cfg.character = { code: "x" } as never;
  cfg.worn = [
    { slot: "Amulet", name: "A", mods: [], rarity: "Rare", corrupted: true },
    { slot: "Left ring", name: "L", mods: [], rarity: "Rare" },
    { slot: "Boots", name: "B", mods: [], rarity: "Rare" },
  ];
  return cfg;
};

describe("quality for rings and amulets", () => {
  beforeEach(() => {
    said.adds = {
      "Left ring Reaver": [0.03, 0],
      "Left ring Tul's": [0.01, 0.01],
      "Left ring Flesh": [0, 0.5],
      "Left ring Sibilant": [0.4, 0],
    };
  });
  it("counts four of each, within the budget, and none on a corrupted piece", () => {
    const { slots, left } = rankCatalysts(you(), priceOf, 30);
    expect(left).toBe(0);
    expect(slots.map((s) => [s.slot, s.corrupted])).toEqual([
      ["Amulet", true],
      ["Left ring", false],
    ]);
    expect(slots[0].rows).toEqual([]);
    expect(slots[1].rows.map((r) => [r.name, r.ex])).toEqual([
      ["Reaver Catalyst", 20],
      ["Tul's Catalyst", 4],
    ]);
  });
  it("says what one does even where it is worse than what you have", () => {
    said.adds["Left ring Neural"] = [-0.1, 0];
    const { slots } = rankCatalysts(you(), priceOf, null, "Neural Catalyst");
    expect(slots[1].rows).toHaveLength(1);
    expect(slots[1].rows[0].gain.damage).toBe(-0.1);
  });
});

describe("quality for jewels", () => {
  const withJewels = () => {
    const cfg = you();
    const jewel = (node: number, name: string, base: string, line: string) => ({
      ...{ node, name, base, rarity: "RARE", lines: [line] },
    });
    cfg.character!.jewels = [
      jewel(1, "Dull", "Ruby", "10% increased Fire Damage"),
      jewel(2, "Keen", "Emerald", "12% increased Cold Damage"),
      jewel(3, "Old", "Time-Lost Emerald", "12% increased Cold Damage"),
    ];
    return cfg;
  };
  const price = (n: string) => (n === "Refined Tul's Catalyst" ? 30 : 200);
  beforeEach(() => {
    said.adds = { "Jewel 2 Tul's": [0.02, 0], "Jewel 1 Xoph's": [0.5, 0] };
  });
  it("tries a Refined kind where the jewel has such a mod, the best jewel first", () => {
    const { slots } = rankRefined(withJewels(), price, 150);
    expect(slots.map((s) => s.worn)).toEqual(["Keen", "Dull"]);
    expect(slots[0].rows.map((r) => [r.name, r.ex])).toEqual([
      ["Refined Tul's Catalyst", 120],
    ]);
    // too dear
    expect(slots[1].rows).toEqual([]);
    const fire = rankRefined(
      withJewels(),
      price,
      null,
      "Refined Xoph's Catalyst",
    );
    expect(fire.slots[0].worn).toBe("Dull");
  });
  it("knows which catalysts those are", () => {
    expect(isRefined("Refined Uul-Netol's Catalyst")).toBe(true);
    expect(isRefined("Uul-Netol's Catalyst")).toBe(false);
  });
});
