import { describe, expect, it, vi } from "vitest";
import {
  canRebase,
  isCounted,
  rankBases,
  sayBuiltIn,
} from "@/web/gloam/base-gains";
import { defaultGloam } from "@/web/gloam/config";
import { enemyOf } from "@/web/gloam/full-damage";

const said = vi.hoisted(() => ({
  adds: {} as Record<string, number | null | undefined>,
}));
vi.mock("@/web/gloam/full-damage", async (load) => ({
  ...(await load<object>()),
  baseAdds: (_: unknown, swap: { name: string }, kind = "rebase") =>
    kind === "rebase" ? said.adds[swap.name] : 0,
}));

const you = (rarity = "Rare") => {
  const cfg = defaultGloam();
  cfg.character = { code: "x", level: 74 } as never;
  cfg.worn = [
    { slot: "Set I main hand", name: "A", base: "Cinquedea", mods: [], rarity },
  ];
  return cfg;
};

describe("another base under your mods", () => {
  it("waits until every base was tried", () => {
    said.adds = { "Honed Dagger": 0.03, "Plate Piercer": undefined };
    const names = ["Honed Dagger", "Plate Piercer"];
    expect(rankBases(you(), "Set I main hand", names)).toBeUndefined();
    said.adds["Plate Piercer"] = null;
    const got = rankBases(you(), "Set I main hand", names)!;
    expect(Object.keys(got)).toEqual(["Honed Dagger"]);
    expect(got["Honed Dagger"].damage).toBe(0.03);
  });
  it("leaves uniques and empty slots alone", () => {
    expect(canRebase(you("Unique"), "Set I main hand")).toBe(false);
    expect(rankBases(you(), "Helmet", ["Velvet Cap"])).toBeNull();
  });
  it("puts what no number shows into words", () => {
    expect(sayBuiltIn(["Ambushing Strikes are Lunaris Boosted"])).toMatch(
      /turns to cold/,
    );
    expect(sayBuiltIn(["+(5-7) to Maximum Darkness"])).toBe("");
    const lucky = ["Damage of Ambushing Hits with this weapon is Lucky"];
    expect(isCounted(lucky, true)).toBe(true);
    expect(isCounted(lucky, false)).toBe(false);
    expect(
      isCounted(["Ambushing Hits with this weapon Break (4-5) Armour"], true),
    ).toBe(false);
  });
});

it("counts damage against what you meet at your level, unless you picked", () => {
  const cfg = defaultGloam();
  cfg.character = { level: 74 } as never;
  expect(enemyOf(cfg)).toBe("Boss");
  cfg.character = { level: 92 } as never;
  expect(enemyOf(cfg)).toBe("Pinnacle");
  cfg.play = { ...cfg.play, enemy: "None" } as never;
  expect(enemyOf(cfg)).toBe("None");
});
