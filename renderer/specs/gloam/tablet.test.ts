import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { rankFarms } from "@/web/gloam/farms";
import { readTablet } from "@/web/gloam/maps";
import { mapCost, tabletFacts } from "@/web/gloam/tablet";

const tablet = (base: string, ...mods: string[]) =>
  parseClipboard(
    `Item Class: Tablet\nRarity: Rare\nDire Thing\n${base} Tablet\n--------\nItem Level: 80\n--------\n${mods
      .map((m) => `{ Suffix Modifier "X" (Tier: 1) }\n${m}`)
      .join("\n")}`,
  )._unsafeUnwrap();
const farms = () =>
  rankFarms({
    tier: 15,
    res: { fire: 75, cold: 75, lightning: 75, chaos: 40 },
    budgetEx: 1e6,
    toEx: (n) => n,
  });

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("a tablet on the Item page", () => {
  it("knows mods that no guide rates", () => {
    const read = (base: string, mod: string) =>
      readTablet(tablet(base, mod)).lines.map((l) => [
        l.line.label,
        l.value,
        l.line.grade,
      ]);
    expect(
      read(
        "Ritual",
        "Rerolling Favours at Ritual Altars in Map costs 25(30-20)% reduced Tribute",
      ),
    ).toEqual([["Cheaper rerolls", 25, 1]]);
    expect(
      read("Delirium", "Delirium Fog in Map dissipates 25(30-20)% slower"),
    ).toEqual([["Fog fades slower", 25, 1]]);
    expect(
      read("Temple", "1 extra pack of Monsters around Vaal Beacons in Map"),
    ).toEqual([["Extra pack at Beacons", 1, 1]]);
  });
  it("names the farms that take it", () => {
    const f = tabletFacts(
      tablet(
        "Ritual",
        "Ritual Favours in Map have 68(35-70)% increased chance to be Omens",
        "Map contains an additional Essence",
      ),
      farms(),
    );
    expect(f.farms.map((x) => x.id).sort()).toEqual(["essence", "ritual"]);
    expect(f.lines.map((l) => l.does)).toEqual([
      "sells, and a high roll",
      "helps on any map",
    ]);
    expect(f.better).toEqual(["Extra Favour rerolls", "More Tribute"]);
    expect(f.adds).toBe("Adds Ritual Altars to the map.");
  });
  it("says what a map with it costs", () => {
    const say = (n: number) => `${n} ex`;
    expect(mapCost(10, 11, say)).toBe(
      "It has 10 uses left. Used instead of sold, it costs you about 1.1 ex a map.",
    );
    expect(mapCost(1, null, say)).toBe("It has 1 use left, one a map.");
    expect(mapCost(null, 11, say)).toBe("");
  });
});
