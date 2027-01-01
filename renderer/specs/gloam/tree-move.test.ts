import { readFileSync } from "fs";
import { describe as group, expect, it } from "vitest";
import {
  describe,
  lanesOf,
  nearPoints,
  openTree,
  RawTree,
  startOf,
} from "@/web/gloam/tree";
import type { TreeSpec } from "@/web/gloam/config";
import { covered, cutsOf, lossOf, movesFor } from "@/web/gloam/tree-move";

const data = openTree(
  JSON.parse(
    readFileSync("public/data/gloam/passive-tree.json", "utf8"),
  ) as RawTree,
);
const START = startOf(data, "Shadow")!;
/** a tree that grew evenly from the start */
function grown(size: number) {
  const nodes = [START];
  for (const at of nodes) {
    for (const to of data.next.get(at) ?? []) {
      const n = data.nodes.get(to)!;
      if (nodes.length > size) break;
      if (nodes.includes(to) || n.kind === "s" || n.only || n.free) continue;
      if (n.ascendancy || n.kind === "k") continue;
      nodes.push(to);
    }
  }
  const attrs: TreeSpec["attrs"] = Object.fromEntries(
    nodes
      .filter((id) => data.nodes.get(id)!.kind === "a")
      .map((id) => [id, "Dexterity" as const]),
  );
  return {
    title: "t",
    version: "1_0",
    classId: 4,
    ascendancy: "Shadow1",
    nodes,
    sets: {},
    attrs,
  };
}
const mine = grown(70);
const plenty = { str: 999, dex: 999, int: 999 };
const statsOf = (id: number) =>
  describe(data.nodes.get(id)!, "Shadow", mine).stats;
const holds = (nodes: Set<number>) => {
  const seen = [START];
  for (const at of seen)
    for (const to of data.next.get(at) ?? [])
      if (nodes.has(to) && !seen.includes(to)) seen.push(to);
  return seen.length === nodes.size;
};

group("points to move", () => {
  it("knows which lines the numbers cover", () => {
    expect(covered(["10% increased Attack Damage"])).toBe(true);
    expect(covered(["12% increased Evasion Rating", "+10 to Dexterity"])).toBe(
      true,
    );
    for (const l of [
      "20% increased Damage for each type of Elemental Ailment on Enemy",
      "20% increased Damage with Hits against Blinded Enemies",
      "+1 to maximum Cold Infusions",
      "3% increased Movement Speed",
      "+5 to any Attribute",
      "Companions deal 12% increased Damage",
      "+30 to Spirit",
    ])
      expect(covered(["10% increased Attack Damage", l]), l).toBe(false);
  });
  it("never cuts the tree, and leaves alone what no number shows", () => {
    const cuts = cutsOf(data, mine, plenty);
    expect(cuts.length).toBeGreaterThan(3);
    for (const { ids } of cuts) {
      expect(holds(new Set(mine.nodes.filter((x) => !ids.includes(x))))).toBe(
        true,
      );
      expect(covered(ids.flatMap(statsOf))).toBe(true);
    }
  });
  it("doesn't give up an attribute you need, or may need", () => {
    const withAttrs = (
      spare: typeof plenty | Record<"str" | "dex" | "int", null>,
    ) => cutsOf(data, mine, spare).filter((c) => c.attrs.dex).length;
    expect(withAttrs(plenty)).toBeGreaterThan(0);
    expect(withAttrs({ str: 0, dex: 0, int: 0 })).toBe(0);
    expect(withAttrs({ str: null, dex: null, int: null })).toBe(0);
  });
  it("pays for a point with the ones that do least, each of them once", () => {
    const cuts = cutsOf(data, mine, plenty).map((cut) => ({
      cut,
      loss: lossOf(cut, () => ({ damage: 0.001, survival: 0 })),
    }));
    const adds = nearPoints(data, mine, 2)
      .slice(0, 3)
      .map((p) => ({ ...p, gain: { damage: 0.05, survival: 0 } }));
    const moves = movesFor(data, mine, plenty, cuts, adds);
    expect(moves.length).toBeGreaterThan(0);
    const off = moves.flatMap((m) => m.off);
    expect(new Set(off).size).toBe(off.length);
    const now = new Set(lanesOf(mine).keys());
    for (const m of moves) {
      expect(m.off.length).toBeGreaterThanOrEqual(m.on.length);
      m.off.forEach((id) => now.delete(id));
      m.on.forEach((id) => now.add(id));
    }
    expect(holds(now)).toBe(true);
  });
  it("doesn't trade survival for damage", () => {
    const cuts = cutsOf(data, mine, plenty).map((cut) => ({
      cut,
      loss: lossOf(cut, () => ({ damage: 0, survival: 0.03 })),
    }));
    const adds = nearPoints(data, mine, 1).map((p) => ({
      ...p,
      gain: { damage: 0.2, survival: 0 },
    }));
    expect(movesFor(data, mine, plenty, cuts, adds)).toEqual([]);
  });
});
