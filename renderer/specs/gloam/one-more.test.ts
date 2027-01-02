import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, evaluateFit, wornFrom } from "@/web/gloam/build";
import { whatDoes } from "@/web/gloam/glossary";
import {
  adviseCraft,
  essenceMods,
  setCraftData,
  sureMods,
} from "@/web/gloam/craft";
import { sayOmen } from "@/web/gloam/omens";
import {
  adderOf,
  omenAdder,
  oneMore,
  reforge,
  swapOn,
} from "@/web/gloam/one-more";
import { wornText } from "@/web/gloam/open-item";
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
    cfg.res = { fire: 20, cold: 75, lightning: 20, chaos: 0 };
    cfg.worn = [worn(FOUR)];
    const step = suggest(cfg, price).find((s) => s.id === "one-more");
    const swapped = suggest(cfg, price).some(
      (s) => s.want?.slot === "Left ring",
    );
    expect(Boolean(step)).toBe(!swapped);
  });
  it("opens the piece itself, from the copy or from the build's code", async () => {
    const cfg = defaultGloam();
    cfg.worn = [worn(FOUR)];
    expect(await wornText(cfg, "Left ring")).toContain("Grim Loop");
    expect(await wornText(cfg, "Right ring")).toBeNull();
    // crafting on what you wear ends in wearing it, never in listing it
    const fit = evaluateFit(ring(FOUR), cfg);
    expect(fit.own).toBe(true);
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    const advice = adviseCraft(ring(FOUR), fit, cfg, price, null)!;
    expect(advice.route?.kind).toBe("own");
  });
  it("says where the orb or bone you hold does the most", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    const on = (name: string) =>
      oneMore(worn(FOUR), cfg, price, adderOf(name)!);
    // a bone shows three to pick from, so it helps more often than one orb
    expect(on("Preserved Collarbone")!.chance).toBeGreaterThan(
      on("Exalted Orb")!.chance * 1.5,
    );
    // what you hold is free, a dear orb too
    expect(on("Perfect Exalted Orb")!.orb).toBe("Perfect Exalted Orb");
    // ribs are for armour, and gnawed bones stop at item level 64
    expect(on("Preserved Rib")).toBeNull();
    expect(on("Gnawed Collarbone")).toBeNull();
    expect(adderOf("Chaos Orb")).toBeNull();
  });
  it("says which mod a Forgemark should go on", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    // the evasion and the dexterity do least, the life and the cold stay
    const gold = reforge(worn(FOUR), cfg, "Auric Gold")!;
    expect(gold.out).toMatch(/Dexterity|Evasion/);
    expect(gold.chance).toBeGreaterThan(0.1);
    // gold is for jewellery, hides are for armour and belts
    expect(reforge(worn(FOUR), cfg, "Scarlet Hide")).toBeNull();
    expect(
      reforge({ ...worn(FOUR), locked: true }, cfg, "Auric Gold"),
    ).toBeNull();
    // the plain kind stops at item level 64
    const weak = ["+12 to maximum Life", "+5 to Dexterity"];
    const plain = (itemLevel: number) =>
      reforge({ ...worn(weak), itemLevel }, cfg, "Vermilion Gold");
    expect(plain(64)).not.toBeNull();
    expect(plain(65)).toBeNull();
    // what the base has built in is no mod to mark, nor one that is taken
    expect(worn(FOUR).mods.filter((m) => m.implicit)).toHaveLength(1);
    expect(oneMore(worn(FOUR), cfg, price)!.hope).toContain("Lightning res");
  });
  it("leaves Scarlet Hide out on gloves of item level 76", () => {
    // Jay's Brimstone Hold, 1 Jan 2027
    const gloves = (level: number) =>
      parseClipboard(
        withHeadings(`Item Class: Gloves
Rarity: Rare
Brimstone Hold
War Wraps
--------
Item Level: ${level}
--------
+18% to Cold Resistance (implicit)
--------
Adds 10 to 15 Physical Damage to Attacks
54% increased Evasion and Energy Shield
Adds 6 to 9 Cold damage to Attacks
+31% to Fire Resistance
+11 to Dexterity
+33% to Lightning Resistance`),
      )._unsafeUnwrap();
    const cfg = defaultGloam();
    const uses = (level: number, ask: (name: string) => number | null) => {
      const item = gloves(level);
      const advice = adviseCraft(item, evaluateFit(item, cfg), cfg, ask, null);
      return JSON.stringify(advice);
    };
    const hides = (name: string) => (/Hide$/.test(name) ? 1 : null);
    expect(uses(64, hides)).toContain("Scarlet Hide");
    expect(uses(76, hides)).not.toContain("Scarlet Hide");
    expect(uses(76, hides)).toContain("Incurable Hide");
  });
  it("never calls a craft done before the first orb", () => {
    // the mods beat what you wear, the whole build says you would be weaker
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    cfg.worn = [worn(["+10 to maximum Life"])];
    const fit = {
      ...evaluateFit(ring(FOUR), cfg, "Left ring"),
      upgrade: false,
    };
    const { plan, stop } = adviseCraft(ring(FOUR), fit, cfg, price, null)!;
    const [, goal, now] = /reaches ([\d.]+) \(now ([\d.]+)\)/.exec(
      stop.join(),
    )!;
    expect(Number(goal)).toBeGreaterThan(Number(now));
    expect(plan!.cost).toBeGreaterThan(0.5);
  });
  it("says what an omen makes of the next orb or bone", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    const w = worn(["+30% to Cold Resistance", "+80 to maximum Life"]);
    const chance = (name: string, kind: "with" | "plain") =>
      oneMore(w, cfg, price, omenAdder(name)![kind])!.chance;
    // resistances are suffixes
    const dex = "Omen of Dextral Exaltation";
    expect(chance(dex, "with")).toBeGreaterThan(chance(dex, "plain"));
    expect(omenAdder("Omen of Whittling")).toBeNull();
  });
  it("says which omens to carry and which to sell", () => {
    const cfg = defaultGloam();
    const fmt = (ex: number) => `${ex} ex`;
    const say = (name: string, ex: number | null) =>
      sayOmen(name, cfg, ex, fmt);
    expect(say("Omen of Amelioration", 41)).toContain("2.5% of a level");
    expect(say("Omen of Greater Exaltation", 5)).toContain("do the same");
    expect(say("Omen of Whittling", 2270)).toContain("one to sell");
    expect(say("Omen of Dextral Exaltation", 12)).toBe("");
    expect(say("Omen of Whittling", null)).toBe("");
  });
  it("says what an Alloy does to a rare you wear", () => {
    const cfg = defaultGloam();
    cfg.res = { fire: 20, cold: 20, lightning: 20, chaos: 0 };
    const two = [
      "+40% to Cold Resistance",
      "+20% increased Light Radius".slice(1),
    ];
    const swift = swapOn(worn(two), cfg, "Swift Alloy")!;
    expect(swift).toMatchObject({
      slot: "Left ring",
      into: "(7-9)% increased Attack Speed",
      chance: 0.5,
      of: 2,
    });
    expect(swift.risks).toEqual(["+40% to Cold Resistance"]);
    expect(swapOn(worn(two), cfg, "Exalted Orb")).toBeNull();
    expect(
      swapOn(worn(two, "\n--------\nCorrupted"), cfg, "Swift Alloy"),
    ).toBeNull();
    // three suffixes are on it, so there is no room for a fourth
    const full = worn([
      "+30% to Cold Resistance",
      "+20 to Dexterity",
      "+20 to Strength",
    ]);
    expect(swapOn(full, cfg, "Swift Alloy")).toBeNull();
    // nothing for a build without Runic Ward
    expect(swapOn(worn(two), cfg, "Adaptive Alloy")).toBeNull();
    expect(essenceMods("Swift Alloy")).toMatchObject({ swaps: true });
    expect(whatDoes("Swift Alloy")).toContain("every time");
  });
  it("lists the mods that always land on a base", () => {
    const names = (base: string, level: number) =>
      sureMods(base, level).map((m) => m.name);
    expect(names("Topaz Ring", 75)).toContain("Swift Alloy");
    expect(names("Topaz Ring", 75)).toContain("Essence of Hysteria");
    // the essences ask for more than the Alloy
    expect(names("Topaz Ring", 50)).toContain("Swift Alloy");
    expect(names("Topaz Ring", 50)).not.toContain("Essence of Hysteria");
    expect(names("Suede Bracers", 75)).not.toContain("Adaptive Alloy");
  });
  it("knows the two essences of 1.0.1", () => {
    const on = (name: string) => essenceMods(name)!.on.map((k) => k.kind);
    expect(on("Bloodbound Essence")).toContain("Dagger");
    expect(on("Essence of the Sanguar")).toEqual(["Staff", "Wand"]);
    expect(whatDoes("Bloodbound Essence")).toContain("every time");
    // the mod is of level 63
    const names = (base: string, level: number) =>
      sureMods(base, level).map((m) => m.name);
    expect(names("Cinquedea", 62)).not.toContain("Bloodbound Essence");
    expect(names("Cinquedea", 63)).toContain("Bloodbound Essence");
  });
});
