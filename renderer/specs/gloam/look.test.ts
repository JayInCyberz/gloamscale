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
  lookOf,
  MISSING,
  toneOf,
} from "@/web/ui/art";
import { THEMES } from "@/web/gloam/themes";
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
