import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { beltSteps } from "@/web/gloam/belt";
import { defaultGloam } from "@/web/gloam/config";
import { startGear, takeBelt } from "@/web/gloam/gear-read";

const read = (kind: string, name: string) =>
  parseClipboard(
    `Item Class: ${kind}\nRarity: Magic\n${name}\n--------\nItem Level: 78\n`,
  )._unsafeUnwrap();
const charm = (name: string) => read("Charms", `Analyst's ${name} Charm`);

describe("flasks and charms you use", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const take = (...items: ReturnType<typeof read>[]) => {
    let belt = [{ base: "Old Charm" }];
    let state = startGear("main", [], 0);
    const said = items.map((i) => {
      const t = takeBelt(i, belt, state, 1);
      if (t.belt && t.read) [belt, state] = [t.belt, t.read];
      return t.ok;
    });
    return { belt, said };
  };
  const ids = (...bases: string[]) => {
    const cfg = defaultGloam();
    cfg.res = { fire: 75, cold: 40, lightning: 2, chaos: 0 };
    cfg.readBelt = bases.map((base) => ({ base }));
    return beltSteps(cfg, 84);
  };

  it("reads them in: one flask of a kind, three charms", () => {
    const { belt, said } = take(
      read("Life Flasks", "Dense Giant Life Flask"),
      read("Life Flasks", "Dense Ultimate Life Flask of the Foliage"),
      charm("Thawing"),
      charm("Ruby"),
      charm("Stone"),
      charm("Silver"),
      charm("Ruby"),
    );
    expect(said).toEqual([true, true, true, true, true, false, true]);
    expect(belt.map((b) => b.base).sort()).toEqual([
      "Ruby Charm",
      "Stone Charm",
      "Thawing Charm",
      "Ultimate Life Flask",
    ]);
  });
  it("wants a bigger flask, but leaves a faster one alone", () => {
    const [life] = ids("Giant Life Flask");
    expect(life.title).toBe("Get an Ultimate Life Flask");
    expect(life.why).toContain("Yours is a Giant one: 340 life in 4 seconds.");
    expect(ids("Transcendent Life Flask", "Gargantuan Mana Flask")).toEqual([]);
    expect(ids("Grand Mana Flask")[0].id).toBe("flask-Mana");
  });
  it("swaps a charm that does nothing, once all are known", () => {
    expect(ids("Ruby Charm")).toEqual([]);
    const [thaw] = ids("Ruby Charm", "Topaz Charm", "Silver Charm");
    expect(thaw.title).toBe("Wear a Thawing Charm");
    expect(thaw.why).toContain("your fire resistance is at its cap");
    expect(ids("Ruby Charm", "Thawing Charm", "Silver Charm")[0].title).toBe(
      "Wear a Stone Charm",
    );
    expect(ids("Topaz Charm", "Thawing Charm", "Silver Charm")).toEqual([]);
  });
});
