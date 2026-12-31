import { describe, expect, it } from "vitest";
import {
  AREAS,
  keyOf,
  pathOf,
  quickPages,
  spotOf,
  views,
} from "@/web/gloam/nav";

const pages = AREAS.flatMap((a) => a.groups.flatMap((g) => g.pages));

describe("the menu", () => {
  it("stays small", () => {
    expect(AREAS.length).toBeLessThanOrEqual(5);
    for (const a of AREAS)
      expect(a.groups.length, a.name).toBeLessThanOrEqual(6);
  });
  it("has every page once, with a name and a hint", () => {
    expect(new Set(pages.map((p) => p.key)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.name)).size).toBe(pages.length);
    for (const p of pages) {
      expect(p.key).toBe(keyOf(p.to));
      expect(p.hint, p.name).not.toBe("");
    }
  });
  it("reaches each tab, the small ones too", () => {
    const tabs = new Set(pages.map((p) => p.to.tab));
    for (const t of ["tree", "xp", "regex", "build", "health", "phone"])
      expect(tabs).toContain(t);
    expect(tabs.size).toBe(11);
  });
  it("opens every window on a page that exists", () => {
    for (const [tab, view] of Object.entries(views))
      expect(spotOf(`${tab}/${view}`), tab).toBeDefined();
  });
  it("never mixes two tabs in one group: they are drawn together", () => {
    for (const a of AREAS)
      for (const g of a.groups)
        expect(new Set(g.pages.map((p) => p.to.tab)).size, g.name).toBe(1);
  });
  it("says where a page is, without saying a name twice", () => {
    expect(pathOf("market/flips")).toBe("Market, Deals, Flips");
    expect(pathOf("tree")).toBe("Character, Passive tree");
    expect(pathOf("home")).toBe("");
  });
});

describe("your pages on Home", () => {
  const keys = (pins: string[], recent: string[]) =>
    quickPages(pins, recent).map((p) => p.key);
  it("offers a few to begin with", () => {
    expect(keys([], [])).toHaveLength(6);
    expect(keys([], [])[0]).toBe("character/fix");
  });
  it("puts pinned ones first, then the last used, none twice", () => {
    expect(keys(["regex"], ["loot", "regex", "xp"]).slice(0, 3)).toEqual([
      "regex",
      "loot",
      "xp",
    ]);
    const list = keys(["loot", "loot"], ["loot", "tree"]);
    expect(new Set(list).size).toBe(list.length);
  });
  it("keeps every pin, and drops what no longer exists", () => {
    const many = pages.slice(0, 9).map((p) => p.key);
    expect(keys(many, ["regex"])).toEqual(many);
    expect(keys(["gone/page"], ["home", "item"])).toEqual(keys([], []));
  });
});
