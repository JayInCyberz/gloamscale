import { describe, expect, it } from "vitest";
import {
  buildId,
  buildNow,
  freeName,
  openNew,
  openSaved,
  shelve,
} from "@/web/gloam/builds";
import { defaultGloam, type GuideBuild } from "@/web/gloam/config";

const guide = (name: string, importedAt: number): GuideBuild => ({
  name,
  importedAt,
  className: "Shadow",
  ascendancy: "",
  skillSets: [],
  skillPick: 0,
  gearSets: [{ title: "", gear: [], unread: [] }],
  gearPick: 0,
  done: [],
});
const follow = (link: string) => ({
  link,
  name: "",
  checkedAt: 0,
  mark: "",
  news: null,
});
const start = () => {
  const cfg = defaultGloam();
  openNew(cfg, { guide: guide("A", 1), tree: null, follow: follow("a") });
  return cfg;
};
const saved = { at: 1, tiers: {}, choices: "A's" };

describe("saved builds", () => {
  it("gives each build its own loot filter", () => {
    const cfg = start();
    Object.assign(cfg.loot, { minEx: 5, folder: "F", saved });
    openNew(cfg, { guide: guide("B", 2), tree: null, follow: null });
    expect(cfg.loot.minEx).toBe(5);
    expect(cfg.loot.saved).toBeNull();
    cfg.loot.minEx = 50;
    cfg.loot.folder = "G";
    expect(openSaved(cfg, "1")).toBe(true);
    expect(cfg.guide!.name).toBe("A");
    expect(cfg.loot).toMatchObject({ minEx: 5, folder: "G", saved });
    expect(cfg.follow?.link).toBe("a");
    openSaved(cfg, "2");
    expect(cfg.loot.minEx).toBe(50);
    expect(cfg.planner.shelf.map((p) => p.guide.name)).toEqual(["A"]);
  });
  it("keeps two builds with one name apart", () => {
    const cfg = start();
    for (const at of [2, 3])
      openNew(cfg, { guide: guide("Pasted", at), tree: null, follow: null });
    expect(cfg.guide!.name).toBe("Pasted 2");
    expect(cfg.planner.shelf).toHaveLength(2);
    expect(freeName("A", ["A", "A 2"])).toBe("A 3");
  });
  it("reads the same link again into the same build", () => {
    const cfg = start();
    openNew(cfg, { guide: guide("x", 2), tree: null, follow: follow("a") });
    expect(cfg.planner.shelf).toHaveLength(0);
    expect(buildNow(cfg)).toBe("1");
    openNew(cfg, { guide: guide("B", 3), tree: null, follow: null });
    openNew(cfg, { guide: guide("x", 4), tree: null, follow: follow("a") });
    expect(cfg.guide!.name).toBe("A");
    expect(buildNow(cfg)).toBe("1");
    expect(cfg.planner.shelf.map((p) => p.guide.name)).toEqual(["B"]);
  });
  it("saves your changed copy when the link is read again", () => {
    const cfg = start();
    cfg.guide!.gearSets[0].gear = [
      { slot: "Belt", name: "", base: "", rarity: "Rare", mods: [], own: true },
    ];
    openNew(cfg, { guide: guide("A", 2), tree: null, follow: follow("a") });
    expect(cfg.guide!.name).toBe("A 2");
    expect(cfg.planner.shelf[0].guide.gearSets[0].gear).toHaveLength(1);
  });
  it("makes a copy that shares nothing", () => {
    const cfg = start();
    shelve(cfg, "A, with your changes");
    const [copy] = cfg.planner.shelf;
    expect(copy.guide.gearSets).not.toBe(cfg.guide!.gearSets);
    expect(buildId(copy.guide)).not.toBe(buildNow(cfg));
    expect(copy.follow).toBeNull();
  });
});
