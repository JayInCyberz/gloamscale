import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { beltSteps, fightCharms } from "@/web/gloam/belt";
import { needsThawing } from "@/web/gloam/charms";
import { defaultGloam } from "@/web/gloam/config";
import { startGear, takeBelt, takeCoin } from "@/web/gloam/gear-read";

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

describe("your charms on other pages", () => {
  const wear = (...bases: string[]) => {
    const cfg = defaultGloam();
    cfg.readBelt = bases.map((base) => ({ base: `${base} Charm` }));
    return cfg;
  };
  it("knows whether you can be frozen", () => {
    expect(needsThawing(wear())).toBeNull();
    expect(needsThawing(wear("Ruby"))).toBeNull();
    expect(needsThawing(wear("Ruby", "Stone", "Silver"))).toBe(true);
    expect(needsThawing(wear("Thawing"))).toBe(false);
  });
  it("doesn't take one charm read in for all, next to a build code", () => {
    const cfg = wear();
    cfg.character = { belt: [{ base: "Ruby Charm" }] } as never;
    expect(needsThawing(cfg)).toBe(true);
    cfg.gearRead = { ...startGear("main", [], 0), belt: true };
    expect(needsThawing(cfg)).toBeNull();
  });
  it("names charms for a fight", () => {
    const say = (cfg: ReturnType<typeof wear>, types: string[]) =>
      fightCharms(cfg, types, [
        { el: "fire", have: 60, want: 75 },
        { el: "lightning", have: 2, want: 75 },
      ]).map((c) => c.name + (c.on ? " on" : ""));
    expect(say(wear("Thawing"), ["cold", "lightning", "fire"])).toEqual([
      "Thawing Charm on",
      "Topaz Charm",
      "Grounding Charm",
    ]);
  });
});

describe("Prospero's Coins", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("reads two in, and each one once", () => {
    const coin = (n: number) =>
      parseClipboard(
        `Item Class: Prospero's Coins\nRarity: Magic\nProspero's Coin - Reaper\n--------\nItem Level: 80\n--------\nGain ${n}% of Damage as Extra Lightning Damage\n--------\nCorrupted\n`,
      )._unsafeUnwrap();
    let coins: string[][] = [["an old one"]];
    let state = startGear("main", [], 0);
    const said = [7, 7, 6, 5].map((n) => {
      const t = takeCoin(coin(n), coins, state, 1);
      if (t.coins && t.read) [coins, state] = [t.coins, t.read];
      return t.say;
    });
    expect(said).toEqual([
      "Read in: coin 1",
      "Read already: this coin",
      "Read in: coin 2",
      "2 coins are read in already",
    ]);
    expect(coins).toEqual([
      ["Gain 7% of Damage as Extra Lightning Damage"],
      ["Gain 6% of Damage as Extra Lightning Damage"],
    ]);
  });
});
