import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { ItemRarity, ParsedItem } from "@/parser";
import { sayUnidentified, uniquesOn } from "@/web/gloam/unidentified";

const drop = (refName: string, more = {}) =>
  ({
    isUnidentified: true,
    rarity: ItemRarity.Unique,
    info: { refName },
    ...more,
  }) as ParsedItem;
const say = (item: ParsedItem) =>
  sayUnidentified(
    item,
    (name) => (name === "Headhunter" ? 9000 : name === "Waistgate" ? 2 : null),
    (ex) => `${ex} ex`,
  );

describe("an unidentified unique", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("names what it can be, the dearest first", () => {
    expect(uniquesOn("Heavy Belt")).toContain("Headhunter");
    expect(say(drop("Heavy Belt"))).toContain(
      "can be Headhunter (9000 ex), Waistgate (2 ex)",
    );
  });
  it("says nothing about other things", () => {
    expect(say(drop("Heavy Belt", { isUnidentified: false }))).toBe("");
    expect(say(drop("Heavy Belt", { rarity: ItemRarity.Rare }))).toBe("");
    expect(say(drop("Chaos Orb"))).toBe("");
  });
});
