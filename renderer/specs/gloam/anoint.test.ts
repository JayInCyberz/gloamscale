import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  anoints,
  pickAnoints,
  rankAnoints,
  setAnoints,
} from "@/web/gloam/anoint";
import { defaultGloam } from "@/web/gloam/config";

const said = vi.hoisted(() => ({
  now: [] as string[] | undefined,
  adds: {} as Record<string, [number, number] | null>,
}));
vi.mock("@/web/gloam/full-damage", () => ({
  skillsOf: () => ({ skills: [{}] }),
  pickSkill: () => ({}),
  runesIn: () => said.now,
  instilAdds: (_: unknown, __: unknown, name: string, kind = "instil") =>
    said.adds[name] === null
      ? undefined
      : (said.adds[name] ?? [0, 0])[kind === "instil" ? 0 : 1],
}));
const PRICES: Record<string, number> = { Ire: 1, Envy: 2, Fear: 50 };
const priceOf = (name: string) => PRICES[name] ?? null;

describe("a passive point on the amulet", () => {
  beforeEach(() => {
    said.now = [];
    said.adds = {
      Cheap: [0, 0.05],
      Better: [0.1, 0],
      Dear: [0.5, 0],
      Mine: [0.3, 0],
    };
    setAnoints({
      liquids: ["Ire", "Envy", "Fear", "Unpriced"],
      rows: [
        [1, "Cheap", [0, 0, 0], ["a"]],
        [2, "Better", [1, 1, 0], ["b"]],
        [3, "Dear", [2, 0, 0], ["c"]],
        [4, "Mine", [0, 0, 0], ["d"]],
        [5, "Dark", [0, 0, 1], ["+5 to Maximum Darkness"]],
        [6, "Odd", [0, 0, 3], ["e"]],
      ],
    });
  });
  const you = () => {
    const cfg = defaultGloam();
    cfg.myTree = { at: 0, spec: { nodes: [4] } } as never;
    cfg.character = { skills: [{ name: "Eclipse" }] } as never;
    return cfg;
  };
  it("counts all three, and leaves out what you have or can't pay for", () => {
    const got = rankAnoints(you(), priceOf, 20);
    expect(got.left).toBe(0);
    expect(got.rows.map((r) => [r.name, r.ex])).toEqual([
      ["Better", 5],
      ["Cheap", 3],
    ]);
    expect(got.blind.map((b) => b.name)).toEqual(["Dark"]);
    // without trading a price says nothing
    expect(rankAnoints(you(), () => null, null).rows[0].name).toBe("Dear");
  });
  it("tries just the points one emotion is used for", () => {
    const { rows } = rankAnoints(you(), priceOf, 100, "Envy");
    expect(rows.map((r) => r.name)).toEqual(["Better"]);
  });
  it("says what the one you have is worth", () => {
    said.now = ["Cheap"];
    said.adds[""] = [0, -0.04];
    const { now, rows } = rankAnoints(you(), priceOf, 20);
    expect(now?.names).toEqual(["Cheap"]);
    expect(now?.gain?.survival).toBe(0.04);
    expect(rows.map((r) => r.name)).toEqual(["Better"]);
  });
  it("waits until all is known", () => {
    said.adds.Better = null;
    expect(rankAnoints(you(), priceOf, 20).left).toBe(1);
  });
  it("lists under the best only what costs less", () => {
    const { rows } = rankAnoints(you(), priceOf, 100);
    expect(pickAnoints(rows, "both").map((r) => r.name)).toEqual([
      "Dear",
      "Better",
      "Cheap",
    ]);
    expect(pickAnoints(rows, "survival").map((r) => r.name)).toEqual(["Cheap"]);
  });
  it("has three emotions the exchange knows for every point", () => {
    const data = (f: string) => readFileSync(`public/data/${f}`, "utf8");
    setAnoints(JSON.parse(data("gloam/anoints.json")));
    expect(anoints.value.length).toBeGreaterThan(900);
    const items = data("en/items.ndjson");
    for (const l of new Set(anoints.value.flatMap((a) => a.liquids)))
      expect(items).toContain(`"refName": "${l}"`);
    expect(anoints.value.every((a) => a.liquids.length === 3)).toBe(true);
  });
});
