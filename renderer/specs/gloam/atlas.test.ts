import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FARM_PLANS,
  keepLinked,
  LOCKS,
  openAtlas,
  planAtlas,
  planFor,
  SWITCHED_OFF,
  take,
  TreeId,
  TREES,
  untake,
} from "@/web/gloam/atlas";
import { FARMS } from "@/web/gloam/farms";

const A = openAtlas(
  JSON.parse(readFileSync("public/data/gloam/atlas-tree.json", "utf8")),
);
const ids = Object.keys(TREES) as TreeId[];
const id = (tree: TreeId, name: string) => A[tree].byName.get(name)!.i;

describe("atlas tree", () => {
  it("has the point totals the guides state", () => {
    expect(Object.fromEntries(ids.map((t) => [t, A[t].size]))).toEqual({
      main: 75,
      abyss: 35,
      breach: 32,
      delirium: 31,
      expedition: 24,
      ritual: 36,
      temple: 36,
    });
  });
  it("says which lines GGG switched off, and each is still in the tree", () => {
    for (const off of SWITCHED_OFF) {
      const node = ids.map((t) => A[t].byName.get(off.node)).find(Boolean)!;
      expect(node.s!.filter((l) => /switched off by GGG/.test(l))).toHaveLength(
        1,
      );
    }
  });
  it("has a plan for every farm, with names and choices that exist", () => {
    expect(Object.keys(FARM_PLANS).sort()).toEqual(
      FARMS.map((f) => f.id).sort(),
    );
    const all = ids.flatMap((t) =>
      ["none", ...FARMS.map((f) => f.id)].map((f) => ({
        t,
        plan: planFor(f, t),
      })),
    );
    for (const { t, plan } of all) {
      for (const n of [...plan.goals, ...(plan.last ?? [])])
        expect(A[t].byName.has(n), n).toBe(true);
      for (const [n, o] of Object.entries(plan.picks ?? {}))
        expect(
          A[t].byName.get(n)?.o?.map((x) => x.n),
          n,
        ).toContain(o);
    }
    for (const n of Object.keys(LOCKS))
      expect(
        ids.some((t) => A[t].byName.has(n)),
        n,
      ).toBe(true);
  });
  it("takes every point once, each next to one you have", () => {
    for (const f of FARMS) {
      for (const t of ids) {
        const steps = planAtlas(A[t], [], planFor(f.id, t));
        expect(steps.length).toBe(A[t].size);
        const have = new Set([A[t].start]);
        for (const s of steps) {
          expect(A[t].near.get(s.node.i)!.some((x) => have.has(x))).toBe(true);
          expect(have.has(s.node.i)).toBe(false);
          have.add(s.node.i);
        }
      }
    }
  });
  it("needs as many points as Raiddex counts", () => {
    const steps = planAtlas(A.main, [], planFor("trial", "main"));
    const at = (n: string) => steps.findIndex((s) => s.node.n === n) + 1;
    expect(at("Eons of Contamination")).toBe(3);
    expect(at("Eons of Domination")).toBe(6);
    expect(at("Adaptive Biology")).toBe(8);
    expect(at("Eons of Escalation")).toBe(10);
    expect(at("Environment of the Exceptional")).toBe(15);
    expect(at("Mutating Monsters")).toBe(16);
    expect(at("Divine Power")).toBe(21);
  });
  it("fits ConquestCapped's first 12 Breach points", () => {
    const names = planAtlas(A.breach, [], planFor("breach", "breach"))
      .slice(0, 12)
      .map((s) => s.node.n);
    expect(names).toEqual(
      expect.arrayContaining([
        "Moment of Risk",
        "Shape the Chains",
        "Breeding Program",
        "Tear Open the Rift",
      ]),
    );
  });
  it("marks the way to a point and unmarks what hung on it", () => {
    const got = take(A.breach, [], id("breach", "Moment of Risk"));
    expect(got.length).toBe(4);
    const main = take(A.main, got, id("main", "Eons of Contamination"));
    expect(main.length).toBe(7);
    const less = untake(A.breach, main, id("breach", "Breeding Program"));
    expect(keepLinked(A.breach, less).size).toBe(1);
    expect(keepLinked(A.main, less).size).toBe(3);
  });
  it("goes round points that are still locked", () => {
    const shut = new Set(
      Object.keys(LOCKS).flatMap((n) => A.main.byName.get(n)?.i ?? []),
    );
    const steps = planAtlas(A.main, [], planFor("trial", "main"), shut);
    expect(steps.some((s) => shut.has(s.node.i))).toBe(false);
    // every way to the last part of the tree passes a biome mastery
    const names = steps.map((s) => s.node.n);
    expect(names).toContain("Environment of the Exceptional");
    expect(names).not.toContain("Matriarch's Power");
  });
  it("ignores marks the tree no longer has", () => {
    expect(planAtlas(A.temple, [1, 2, 3], planFor("x", "temple")).length).toBe(
      36,
    );
  });
});
