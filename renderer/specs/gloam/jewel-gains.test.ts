import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, type GloamConfig } from "@/web/gloam/config";
import {
  emptySockets,
  isPlainJewel,
  jewelFit,
  rankJewels,
  sayJewel,
  wornGains,
} from "@/web/gloam/jewel-gains";
import { openTree } from "@/web/gloam/tree";
import { setupTests } from "../vitest.setup";

// the engine's part: a percent of damage for each percent of attack speed
const say = vi.hoisted(() => ({ ready: true }));
vi.mock("@/web/gloam/full-damage", async (all) => ({
  ...(await all<object>()),
  skillsOf: () => ({ skills: [{}] }),
  pickSkill: () => ({}),
  lineAdds: (_: unknown, __: unknown, text: string, kind = "lines") =>
    !say.ready
      ? undefined
      : kind === "lines"
        ? Number(/(\d+)% increased Attack Speed/.exec(text)?.[1] ?? 0) / 100
        : 0,
}));

const jewel = (base: string, rarity = "Rare", speed = 3) =>
  parseClipboard(`Item Class: Jewels
Rarity: ${rarity}
Dusk Bliss
${base}
--------
Item Level: 80
--------
${speed}% increased Attack Speed
14% increased Critical Damage Bonus
--------
Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.
`)._unsafeUnwrap();
const worn = (name: string, speed: number, base = "Emerald") => ({
  node: speed,
  name,
  base,
  rarity: "RARE",
  lines: [`${speed}% increased Attack Speed`],
});
function cfg(jewels: ReturnType<typeof worn>[]): GloamConfig {
  return {
    ...defaultGloam(),
    character: {
      importedAt: 0,
      level: 80,
      className: "Shadow",
      ascendancy: "Assassin",
      stats: {},
      skills: [],
      unread: [],
      code: "x",
      jewels,
    },
  };
}

describe("a jewel on your whole build", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  beforeEach(() => {
    say.ready = true;
  });
  it("leaves out the ones that work on the tree around them", () => {
    expect(isPlainJewel(jewel("Emerald"))).toBe(true);
    expect(isPlainJewel(jewel("Time-Lost Emerald"))).toBe(false);
    const c = cfg([worn("A", 1, "Time-Lost Ruby"), worn("B", 2)]);
    expect(wornGains(c)!.map((g) => g.jewel.name)).toEqual(["B"]);
  });
  it("compares with the weakest you wear", () => {
    const c = cfg([worn("Strong", 4), worn("Weak", 1)]);
    const fit = jewelFit(c, jewel("Emerald"))!;
    expect(fit).toMatchObject({ better: true });
    expect(sayJewel(fit)).toBe("About +3% damage. Your Weak gives +1% damage.");
    expect(jewelFit(c, jewel("Emerald", "Rare", 1))!.better).toBe(false);
    expect(jewelFit(cfg([]), jewel("Emerald"))).toMatchObject({
      weakest: null,
      better: false,
      first: true,
    });
    const alone = jewelFit(cfg([]), jewel("Emerald"))!;
    expect(sayJewel(alone)).toContain("You wear no jewel yet");
    // made from the gear: the jewels just haven't been read in
    const made = cfg([]);
    made.character!.made = "A guide";
    const guess = jewelFit(made, jewel("Emerald"), 2)!;
    expect(guess).toMatchObject({ first: true, empty: 0, unread: true });
    expect(sayJewel(guess)).toContain("Compare it with the weakest jewel");
  });
  it("keeps one for an empty socket, even below your weakest", () => {
    const c = cfg([worn("Strong", 4), worn("Weak", 3)]);
    const weaker = jewel("Emerald", "Rare", 2);
    expect(jewelFit(c, weaker)).toMatchObject({ first: false, better: false });
    const fit = jewelFit(c, weaker, 2)!;
    expect(fit).toMatchObject({ first: true, empty: 2 });
    expect(sayJewel(fit)).toBe(
      "About +2% damage. You have 2 empty jewel sockets on your tree, so it goes straight in.",
    );
    expect(sayJewel(jewelFit(c, weaker, 1)!)).toContain(
      "You have an empty jewel socket on your tree",
    );
  });
  it("counts the sockets on your tree that hold nothing", () => {
    const tree = openTree(
      JSON.parse(readFileSync("public/data/gloam/passive-tree.json", "utf8")),
    );
    const [a, b] = [...tree.nodes.values()].filter((n) => n.kind === "j");
    const c = cfg([{ ...worn("A", 2), node: a.id }]);
    expect(emptySockets(c, tree)).toBeNull();
    c.myTree = {
      spec: {
        title: "Mine",
        version: "1_0",
        classId: 4,
        ascendancy: "Shadow1",
        nodes: [a.id, b.id],
        sets: {},
        attrs: {},
      },
      at: 0,
    };
    expect(emptySockets(c, undefined)).toBeNull();
    expect(emptySockets(c, tree)).toBe(1);
  });
  it("says nothing until everything is worked out", () => {
    say.ready = false;
    const c = cfg([worn("A", 1)]);
    expect(jewelFit(c, jewel("Emerald"))).toBeUndefined();
    expect(rankJewels(c).left).toBeGreaterThan(100);
  });
  it("ranks what a new jewel can roll", () => {
    const { rows, left } = rankJewels(cfg([]));
    expect(left).toBe(0);
    expect(rows[0].line).toMatch(/increased Attack Speed/);
    expect(rows[0].bases).toEqual(["Emerald"]);
  });
});
