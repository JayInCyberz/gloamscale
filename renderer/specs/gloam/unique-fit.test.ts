import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { wornFrom } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { setPieceData } from "@/web/gloam/pieces";
import { hasCatch } from "@/web/gloam/gains";
import { whole } from "@/web/gloam/words";
import { rankUniques, uniqueIn } from "@/web/gloam/unique-fit";

beforeAll(async () => {
  setupTests();
  await init("en");
  setPieceData(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../public/data/gloam/pieces.json"),
        "utf-8",
      ),
    ),
  );
});

describe("uniques tried on your build", () => {
  const cap = () =>
    parseClipboard(
      `Item Class: Helmets\nRarity: Rare\nDoom Crown\nFelt Cap\n--------\nItem Level: 70\n--------\n{ Prefix Modifier "X" (Tier: 3) }\n+20 to maximum Life`,
    )._unsafeUnwrap();
  const cfg = () => ({
    ...defaultGloam(),
    level: 84,
    res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
    worn: [wornFrom(cap(), "Helmet")],
  });
  const price = (name: string) =>
    ({ "Goldrim": 2, "Alpha's Howl": 40, "Carnage Heart": 1 })[name] ?? null;

  it("finds the ones your budget buys that beat what you wear", () => {
    const at = (budget: number) =>
      rankUniques(cfg(), price, budget).rows.map((r) => `${r.slot}: ${r.name}`);
    expect(at(10)).toEqual(["Helmet: Goldrim"]);
    expect(at(100)).toContain("Helmet: Alpha's Howl");
    const [best] = rankUniques(cfg(), price, 10).rows;
    expect(best.gain.survival).toBeGreaterThan(0.1);
    expect(best.lines).toContain("+30% to all Elemental Resistances");
  });
  it("counts the evasion on its base", () => {
    const vest0 = parseClipboard(
      `Item Class: Body Armours\nRarity: Rare\nDoom Coat\nStudded Vest\n--------\nEvasion Rating: 194\n--------\nItem Level: 70\n--------\n{ Prefix Modifier "X" (Tier: 3) }\n+10 to maximum Mana`,
    )._unsafeUnwrap();
    const c = { ...cfg(), worn: [wornFrom(vest0, "Body armour")] };
    const [vest] = rankUniques(
      c,
      (n) => (n === "Dustbloom" ? 2 : null),
      10,
    ).rows;
    // 25% cold resistance alone comes to 6.6%
    expect(vest.gain.survival).toBeGreaterThan(0.1);
  });
  it("has one to name beside a step to replace the piece", () => {
    const { rows } = rankUniques(cfg(), price, 100);
    // the dearer one brings more, but not for its price
    expect(uniqueIn(rows, "Helmet")?.name).toBe("Goldrim");
    expect(uniqueIn(rows, "Boots")).toBeUndefined();
  });
  it("leaves slots alone that weren't read in", () => {
    const { rows, unseen } = rankUniques(cfg(), () => 1, 10);
    expect(new Set(rows.map((r) => r.slot))).toEqual(new Set(["Helmet"]));
    expect(unseen).toContain("Amulet");
    expect(unseen).not.toContain("Helmet");
  });
  it("doesn't offer what you wear already", () => {
    const c = cfg();
    c.worn[0].name = "Goldrim";
    expect(rankUniques(c, price, 10).rows).toEqual([]);
  });
  it("leaves those with a catch to the whole build", () => {
    expect(hasCatch(["20% reduced maximum Life"])).toBe(true);
    expect(hasCatch(["You have no Life Regeneration"])).toBe(true);
    expect(
      hasCatch(["+(25-35)% to Fire Resistance", "-10% to Cold Resistance"]),
    ).toBe(false);
  });
  it("puts a mod that breaks over two lines together", () => {
    expect(
      whole(["Wind Skills count", "as being boosted", "+5 to Strength"]),
    ).toEqual(["Wind Skills count as being boosted", "+5 to Strength"]);
    const by = "Tablets also provide 10% increased Rarity of Items Dropped by";
    expect(whole([by, "Monsters from their mechanic"])).toEqual([
      `${by} Monsters from their mechanic`,
    ]);
    // whole sentences stay apart
    const two = [
      "The Queen's Ritual has more Favours to choose from",
      "The Queen's Ritual has 10 additional Omens",
      "30% reduced Effect of Chill on you",
      "+30% of Armour also applies to Cold Damage",
    ];
    expect(whole(two)).toEqual(two);
  });
});
