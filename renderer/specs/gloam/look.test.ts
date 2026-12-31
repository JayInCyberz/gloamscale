import { beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { init } from "@/assets/data";
import { setupTests } from "../vitest.setup";
import {
  currencyArt,
  GLYPHS,
  glyphOf,
  glyphOfSlot,
  hasArt,
  KIND_ART,
  lookOf,
  MISSING,
  toneOf,
} from "@/web/ui/art";
import { THEMES } from "@/web/gloam/themes";
import { AREAS, PAGE_ART } from "@/web/gloam/nav";
import { BOSSES } from "@/web/gloam/bosses";
import { FARMS } from "@/web/gloam/farms";
import { bc1, openSheet } from "@/web/ui/tree-art";
import { ItemCategory } from "@/parser/meta";

const root = join(__dirname, "../..");
const css = readFileSync(join(root, "src/assets/themes.css"), "utf8");
const light = (rgb: number[]) =>
  rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const hex = (h: string) =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

describe("themes", () => {
  for (const { id } of THEMES) {
    const block = css.split(`[data-theme="${id}"]`)[1]?.split("}")[0] ?? "";
    const of = (name: string) =>
      new RegExp(`--${name}: ([\\d ]+);`)
        .exec(block)![1]
        .split(" ")
        .map(Number);

    it(`${id} stays easy to read`, () => {
      for (const back of ["g-800", "g-900"]) {
        for (const text of ["g-100", "g-200", "g-300", "g-400", "g-500"]) {
          expect(
            contrast(of(text), of(back)),
            `${text} on ${back}`,
          ).toBeGreaterThan(4.5);
        }
        expect(contrast(of("e-400"), of(back))).toBeGreaterThan(4.5);
        for (const [, name, color] of css.matchAll(
          /--(r-\w+): (#[\da-f]{6})/g,
        )) {
          expect(contrast(hex(color), of(back)), name).toBeGreaterThan(4.5);
        }
      }
      expect(contrast(of("g-900"), of("e-500")), "button").toBeGreaterThan(4.5);
    });
  }
});

describe("pictures", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });

  it("come from the game's server, never from the app", () => {
    for (const ref of ["Divine Orb", "Chaos Orb", "Exalted Orb"]) {
      expect(currencyArt(ref)).toMatch(/^https:\/\/web\.poecdn\.com\//);
    }
    expect(currencyArt("Nonsense")).toBe(MISSING);
    expect(hasArt("%NOT_FOUND%")).toBe(false);
  });

  it("finds an item by its name", () => {
    expect(lookOf("Divine Orb")).toMatchObject({ category: "Currency" });
    expect(lookOf("Nonsense")).toBeNull();
    expect(toneOf(null, "Currency")).toBe("coin");
    expect(toneOf("Rare", "Ring")).toBe("rare");
  });

  it("has a drawing for every kind of gear", () => {
    for (const c of [
      ItemCategory.Ring,
      ItemCategory.Dagger,
      ItemCategory.Boots,
      ItemCategory.Focus,
      ItemCategory.Waystone,
      ItemCategory.SkillGem,
    ]) {
      expect(glyphOf(c)).not.toBe("item");
    }
    expect(glyphOfSlot("Left ring")).toBe("ring");
    for (const d of Object.values(GLYPHS))
      expect(d).toMatch(/^M[\d .A-Za-z-]+$/);
  });

  it("finds a real picture for everything a page points at", () => {
    const pages = AREAS.flatMap((a) => a.groups.flatMap((g) => g.pages));
    const bare = [
      ...pages.map((p) => [p.key, PAGE_ART[p.key]]),
      ...BOSSES.map((b) => [b.name, b.art]),
      ...FARMS.map((f) => [f.name, f.art]),
      ...Object.entries(KIND_ART).filter(([kind]) => kind !== "item"),
    ].filter(([, name]) => !name || !hasArt(lookOf(name)?.icon));
    expect(bare).toEqual([]);
  });

  it("knows nearly every item by sight", () => {
    const list = readFileSync(join(root, "public/data/en/items.ndjson"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as { refName?: string; icon: string });
    const none = list.filter((i) => i.refName && !hasArt(i.icon));
    // 1.0 pictures nobody has published yet, see tools/make-art.py
    expect(none.length).toBeLessThan(120);
    for (const i of list.filter((l) => hasArt(l.icon)))
      expect(i.icon).toMatch(
        /^https:\/\/(web\.poecdn\.com\/gen\/image|raw\.githubusercontent\.com\/repoe-fork\/poe2)\//,
      );
    // a dagger build's own daggers
    for (const n of ["Hexed Blade", "Glass Shank", "Ornate Knife"])
      expect(hasArt(lookOf(n)?.icon), n).toBe(true);
  });

  it("reads the picture sheets of the passive tree", () => {
    // red and blue, then: red, blue, two parts red, two parts blue
    const block = [0x00, 0xf8, 0x1f, 0x00, 0b11100100, 0, 0, 0];
    const px = [...bc1(new Uint8Array(block), 0, 4)];
    expect(px.slice(0, 4)).toEqual([255, 0, 0, 255]);
    expect(px.slice(4, 8)).toEqual([0, 0, 255, 255]);
    expect(px.slice(8, 12)).toEqual([170, 0, 85, 255]);
    expect(px.slice(12, 16)).toEqual([85, 0, 170, 255]);
    expect(() => openSheet(new Uint8Array([1, 2, 3]))).toThrow();

    const art = JSON.parse(
      readFileSync(join(root, "public/data/gloam/tree-art.json"), "utf8"),
    ) as { from: string; nodes: Record<string, number[]> };
    // layers move when the sheets are made again, so the address is one commit
    expect(art.from).toMatch(/\/[\da-f]{40}\//);
    const tree = JSON.parse(
      readFileSync(join(root, "public/data/gloam/passive-tree.json"), "utf8"),
    ) as { nodes: Array<{ i: number; k?: string; c?: string[] }> };
    // the data has a "TEMP" picture on a class start
    expect(tree.nodes.filter((n) => n.c && art.nodes[n.i])).toEqual([]);
    const shown = tree.nodes.filter((n) => !["s", "j"].includes(n.k ?? ""));
    const drawn = shown.filter((n) => art.nodes[n.i]);
    expect(drawn.length / shown.length).toBeGreaterThan(0.9);
  });

  it("ships only drawings of its own", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : [p];
      });
    expect(
      walk(join(root, "public/images")).filter((f) => !f.endsWith(".svg")),
    ).toEqual([]);
  });
});
