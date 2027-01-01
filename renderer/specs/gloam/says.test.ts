import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultGloam } from "@/web/gloam/build";
import { whatDoes } from "@/web/gloam/glossary";
import { sayThing } from "@/web/gloam/omens";
import { setSays } from "@/web/gloam/says";

beforeAll(() => {
  setSays(JSON.parse(readFileSync("public/data/gloam/says.json", "utf8")));
});
const cfg = { ...defaultGloam(), budgetEx: 20 };
const say = (name: string, ex: number | null) =>
  sayThing(name, cfg, ex, (n) => `${n} ex`);

describe("what currency, keys and fragments do", () => {
  it("has words without the game's markup or how to click", () => {
    for (const text of Object.values(
      JSON.parse(readFileSync("public/data/gloam/says.json", "utf8")),
    ) as string[]) {
      expect(text).not.toMatch(/[[\]|]|Right click|\n/);
      expect(text).toMatch(/[.!]$/);
    }
  });
  it("says to sell what costs more than a whole upgrade", () => {
    expect(say("Perfect Flux", 900)).toBe(
      "Upgrades the Skills on an item to Level 20. At 900 ex each it is over your budget for a whole upgrade, 20 ex: one to sell, not to use.",
    );
    expect(say("Orb of Alchemy", 1.3)).not.toContain("budget");
    expect(say("Divine Orb", 340)).not.toContain("budget");
    expect(say("Runic Splinter", null)).toBe("This item is no longer usable.");
  });
  it("doesn't repeat what is tried on your gear right below", () => {
    expect(say("Swift Alloy", 9)).toBe("");
    expect(say("Ancient Jawbone", 2500)).toMatch(/^At 2500 ex each/);
    expect(say("Preserved Cranium", 9)).toBe("Desecrates a Rare Jewel.");
    expect(say("Chaos Orb", 22)).toContain("Removes a random modifier");
  });
  it("is found by name in the search too", () => {
    expect(whatDoes("Core Destabiliser")).toContain("Soul Core");
    expect(whatDoes("No Such Thing")).toBe("");
  });
});
