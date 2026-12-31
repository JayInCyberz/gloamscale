import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  openAtlas,
  pickFor,
  planFor,
  type TreeId,
  TREES,
} from "@/web/gloam/atlas";
import { BOSSES } from "@/web/gloam/bosses";
import {
  focusOn,
  HARDER,
  jobFor,
  JOBS,
  masterOf,
  MASTERS,
  missing,
  nextMaster,
  openPicks,
  PATH_SOURCES,
  PATHS,
  PLACES,
  POINT_WHY,
  type Standing,
  thenOn,
  whyOf,
} from "@/web/gloam/endgame";
import { comfort, FARMS } from "@/web/gloam/farms";

const A = openAtlas(
  JSON.parse(readFileSync("public/data/gloam/atlas-tree.json", "utf8")),
);
const ids = Object.keys(TREES) as TreeId[];
const zones = JSON.parse(readFileSync("public/data/gloam/zones.json", "utf8"))
  .zones as Record<string, unknown>;

const at = (
  res: Record<"fire" | "cold" | "lightning" | "chaos", number | null>,
  more: Partial<Standing> = {},
): Standing => ({ ...comfort(res), res, tier: 15, done: [], ...more });
/** Jay's panel on 30 December 2026 */
const LOW = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
const CAPPED = { fire: 75, cold: 75, lightning: 75, chaos: 40 };

describe("what the paths say", () => {
  it("has every step once, and points at things that exist", () => {
    const steps = [...MASTERS, ...PATHS].flatMap((x) => x.steps);
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    for (const s of steps)
      if (s.boss) expect(BOSSES.map((b) => b.id)).toContain(s.boss);
    for (const p of PATHS)
      if (p.farm) expect(FARMS.map((f) => f.id)).toContain(p.farm);
    // one path for every atlas tree
    expect(PATHS.flatMap((p) => p.tree ?? []).sort()).toEqual([...ids].sort());
    for (const [zone, x] of Object.entries(PLACES)) {
      expect(zones, zone).toHaveProperty(zone);
      expect([...PATHS, ...MASTERS].map((p) => p.id)).toContain(x.path);
    }
  });
  it("says for each choice what to pick, and links its sources", () => {
    const used = new Set<string>();
    for (const x of [...MASTERS, ...PATHS, ...JOBS]) {
      expect(x.sources.length, x.name).toBeGreaterThan(0);
      for (const s of x.sources) used.add(s);
    }
    expect([...used].sort()).toEqual(Object.keys(PATH_SOURCES).sort());
    for (const c of PATHS.flatMap((p) => p.choices)) {
      expect(c.options.length, c.ask).toBeGreaterThan(1);
      expect(c.pick, c.ask).not.toBe("");
    }
  });
  it("gives each master 4 rows of 3, one point a step", () => {
    for (const m of MASTERS) {
      const rows = Object.values(m.options).map((o) => o.row);
      expect(rows.sort()).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
      expect(m.steps).toHaveLength(4);
    }
    for (const j of JOBS) {
      expect(j.picks.length).toBeLessThanOrEqual(4);
      for (const p of j.picks)
        expect(masterOf(j.master).options, j.id).toHaveProperty(p);
    }
  });
  it("gives reasons only for points the game has", () => {
    for (const n of [...Object.keys(POINT_WHY), ...HARDER])
      expect(
        ids.some((t) => A[t].byName.has(n)),
        n,
      ).toBe(true);
    for (const n of HARDER) expect(whyOf(n), n).toContain("for good");
  });
  it("explains the first points of every farm", () => {
    for (const f of ["none", ...FARMS.map((x) => x.id)])
      for (const t of ids)
        for (const n of planFor(f, t).goals.slice(0, 3))
          expect(whyOf(n), `${f}, ${t}: ${n}`).not.toBe("");
  });
});

describe("what to focus on", () => {
  it("sends a fragile character to the safe steps first", () => {
    const s = at(LOW);
    const f = focusOn(s);
    expect(f.path.id).toBe("expedition");
    expect(f.next!.missing).toEqual([]);
    expect(thenOn(s, "expedition").map((x) => x.path.id)).toEqual([
      "breach",
      "abyss",
    ]);
  });
  it("puts Breach first once resistances are capped", () => {
    expect(focusOn(at(CAPPED)).path.id).toBe("breach");
  });
  it("moves on when the next step is too hard, and never into Tul and Esh", () => {
    const s = at(LOW, {
      done: ["exp-first", "exp-ocean"],
    });
    expect(focusOn(s).path.id).toBe("breach");
    const later = at(LOW, {
      done: [
        "exp-first",
        "exp-ocean",
        "breach-first",
        "breach-womb",
        "breach-five",
      ],
    });
    expect(focusOn(later).path.id).toBe("abyss");
    const colony = PATHS.find((p) => p.id === "breach")!.steps.find(
      (x) => x.id === "breach-colony",
    )!;
    expect(missing(colony, s)).toEqual(["75% cold res", "75% lightning res"]);
    expect(missing(colony, at(CAPPED))).toEqual([]);
  });
  it("keeps to the path you chose, and leans to the farm you picked", () => {
    expect(focusOn(at(LOW, { own: "ritual" })).path.id).toBe("ritual");
    expect(focusOn(at(CAPPED, { farm: "abyss-chests" })).path.id).toBe("abyss");
  });
  it("always has an answer", () => {
    const done = PATHS.flatMap((p) => p.steps.map((x) => x.id));
    for (const tier of [0, 1, 6, 15])
      for (const res of [LOW, CAPPED])
        for (const d of [[], done]) {
          expect(focusOn(at(res, { tier, done: d })).path).toBeDefined();
          expect(jobFor(at(res, { tier, done: d }))).toBeDefined();
        }
  });
});

describe("which master", () => {
  it("takes the revive while you die, bosses while you climb", () => {
    expect(jobFor(at(LOW)).id).toBe("survive");
    expect(jobFor(at(CAPPED, { tier: 9 })).master).toBe("hilda");
    expect(jobFor(at(CAPPED, { farm: "breach" })).id).toBe("tablets");
    expect(jobFor(at(CAPPED)).id).toBe("juice");
    // an extra revive is no use there
    expect(jobFor(at(LOW, { hard: true })).picks).not.toContain(
      "Stitch the Flesh",
    );
  });
  it("unlocks Doryani first when fragile, then Hilda, Jado last", () => {
    expect(nextMaster(at(LOW))!.next.step.id).toBe("doryani-1");
    expect(nextMaster(at(LOW, { done: ["doryani-1"] }))!.next.step.id).toBe(
      "hilda-1",
    );
    expect(nextMaster(at(CAPPED))!.master.id).toBe("hilda");
    // no tier 6 yet: the camp needs none
    expect(nextMaster(at(LOW, { tier: 3 }))!.master.id).toBe("hilda");
  });
  it("opens a row with each point", () => {
    const survive = JOBS.find((j) => j.id === "survive")!;
    expect(openPicks(survive, [])).toEqual([]);
    expect(openPicks(survive, ["doryani-1", "doryani-2"])).toEqual([
      "Stitch the Flesh",
    ]);
    expect(openPicks(survive, ["doryani-1", "doryani-2", "doryani-3"])).toEqual(
      ["Stitch the Flesh", "Hidden Patterns"],
    );
  });
});

it("takes the safer choice of a point while resistances are low", () => {
  const plan = planFor("breach", "main");
  const node = A.main.byName.get("Nemesis Rising")!;
  expect(pickFor(plan, node)!.n).toBe("Effectiveness");
  expect(pickFor(plan, node, true)!.n).toBe("Rarity");
  // and every one of them is a choice that exists
  for (const t of ids)
    for (const f of FARMS)
      for (const n of A[t].nodes.values())
        if (pickFor(planFor(f.id, t), n))
          expect(pickFor(planFor(f.id, t), n, true), n.n).not.toBeNull();
});
