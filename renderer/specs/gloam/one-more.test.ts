import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { setCraftData } from "@/web/gloam/craft";
import { oneMore } from "@/web/gloam/one-more";
import { withHeadings } from "@/web/gloam/pob";
import { suggest } from "@/web/gloam/suggest";
import { setTiers } from "@/web/gloam/tiers";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  const data = (name: string) =>
    JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
  setCraftData(data("craft"));
  setTiers(data("tiers"));
});

const ring = (lines: string[], more = "") =>
  parseClipboard(
    withHeadings(
      `Item Class: Rings
Rarity: Rare
Grim Loop
Topaz Ring
--------
Item Level: 75
--------
+25% to Lightning Resistance (implicit)
--------
${lines.join("\n")}${more}`,
    ),
  )._unsafeUnwrap();
const FOUR = [
  "+80 to maximum Life",
  "+30% to Cold Resistance",
  "+20 to Dexterity",
  "+100 to Evasion Rating",
];
// what an import hands over when its code names no prefixes
const worn = (lines: string[], more = "") =>
  wornFrom(ring(lines, more), "Left ring", { open: undefined });
const price = (name: string) => (name === "Greater Exalted Orb" ? 4.7 : null);

describe("room for one more mod", () => {
  it("counts the mods of a worn rare", () => {
    expect(worn(FOUR)).toMatchObject({ free: 2, itemLevel: 75 });
    // the sides are looked up: life and evasion, cold and dexterity
    expect(worn(FOUR).open).toEqual({ prefixes: 1, suffixes: 1 });
    // lines the tables don't know may be either
    const odd = [...FOUR, "Immune to Chill", "Cannot be Frozen"];
    expect(worn(odd)).toMatchObject({ free: 0, open: undefined });
    expect(worn(FOUR, "\n--------\nCorrupted").free).toBeUndefined();
  });
  it("names the orb, the odds and what to hope for", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 75, lightning: 75, chaos: 0 };
    const one = oneMore(worn(FOUR), cfg, price)!;
    expect(one.free).toBe(2);
    expect(one.chance).toBeGreaterThan(0.1);
    expect(one.chance).toBeLessThan(0.7);
    // life is on it, cold is capped
    expect(one.hope).toContain("Fire res");
    expect(one.hope).not.toContain("Cold res");
    expect(one.hope).not.toContain("Life");
    cfg.budgetEx = 2;
    expect(oneMore(worn(FOUR), cfg, price)!.orb).toBe("Exalted Orb");
    const full = [...FOUR, "+30 to maximum Mana", "+20 to Strength"];
    expect(oneMore(worn(full), cfg, price)).toBeNull();
  });
  it("is a step under What to fix, for pieces you keep", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 75, lightning: 75, chaos: 40 };
    cfg.worn = [worn(FOUR)];
    const step = suggest(cfg, price).find((s) => s.id === "one-more");
    const swapped = suggest(cfg, price).some(
      (s) => s.want?.slot === "Left ring",
    );
    expect(Boolean(step)).toBe(!swapped);
  });
});
