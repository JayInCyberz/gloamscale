import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  defaultGloam as freshGloam,
  evaluateFit,
  mainMods,
  nameOf,
  priceFromListings,
  titleOf,
  verdict,
  wornFrom,
} from "@/web/gloam/build";
import { adviseCraft, craftToSell, setCraftData } from "@/web/gloam/craft";
import { finishedRequest } from "@/web/gloam/finished";
import {
  brief,
  craftFirst,
  craftWhy,
  lowRolls,
  modRows,
  rollLine,
  spots,
  versusWorn,
} from "@/web/gloam/sheet";
import { setTiers } from "@/web/gloam/tiers";

/** a character with a cold and a chaos gap, setup behind it */
const defaultGloam = (): ReturnType<typeof freshGloam> => ({
  ...freshGloam(),
  setup: "done",
  res: { cold: 2, chaos: -15, lightning: null, fire: null },
});

const json = (f: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${f}.json`, "utf8"));
const parse = (text: string) => {
  const r = parseClipboard(text);
  if (r.isErr()) throw new Error(JSON.stringify(r.error));
  return r.value;
};
const ring = (mods: string[], tail = "") => `Item Class: Rings
Rarity: Rare
Gloom Loop
Sapphire Ring
--------
Requires: Level 40
--------
Item Level: 78
--------
{ Implicit Modifier — Elemental, Cold, Resistance }
+25(20-30)% to Cold Resistance (implicit)
--------
${mods.join("\n")}${tail}`;
const LIFE = `{ Prefix Modifier "Robust" (Tier: 3) — Life }
+82(80-99) to maximum Life`;
const CHAOS = `{ Suffix Modifier "of Exile" (Tier: 2) — Chaos, Resistance }
+20(20-23)% to Chaos Resistance`;
const COLD = `{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }
+30(26-30)% to Cold Resistance`;
const INT = `{ Suffix Modifier "of the Student" (Tier: 7) — Attribute }
+10(9-12) to Intelligence`;
const DOWN = "\n--------\nCorrupted";

const EX: Record<string, number> = {
  "Regal Orb": 0.6,
  "Greater Regal Orb": 3,
  "Greater Exalted Orb": 4,
  "Perfect Exalted Orb": 40,
};
const cost = (n: string) => EX[n] ?? null;

beforeAll(() => {
  setCraftData(json("craft"));
  setTiers(json("tiers"));
});
beforeEach(async () => {
  setupTests();
  await init("en");
});

const cfg = (worn: string[] = []) => ({
  ...defaultGloam(),
  worn: worn.map((w, i) => wornFrom(parse(w), ["Left ring", "Right ring"][i])),
});

describe("item sheet", () => {
  it("shows each mod with its own numbers, tier and place in the range", () => {
    const item = parse(ring([LIFE, CHAOS, COLD, INT]));
    const c = cfg();
    const rows = modRows(item, c, evaluateFit(item, c));
    expect(rows.map((r) => [r.side, r.tier, r.sell])).toEqual([
      ["implicit", null, expect.any(String)],
      ["prefix", 3, "good"],
      ["suffix", 2, "good"],
      ["suffix", 4, "good"],
      ["suffix", 7, "average"],
    ]);
    // two cold lines, each with its own roll
    expect(rows[0].text).toContain("25%");
    expect(rows[3].text).toContain("30%");
    expect(rows[3].range).toEqual({ min: 26, max: 30, at: 1 });
    expect(rows[1].range!.at).toBeCloseTo(2 / 19);
    expect(rows[2].you).toBe("good");
    expect(rows[4].you).toBe("bad");
    expect(lowRolls(rows).map((r) => r.side)).toEqual(["prefix", "suffix"]);
    expect(rollLine(rows)).toBe("For a buyer: 3 good, 1 average.");
  });

  it("counts resistance past the cap for nothing", () => {
    const item = parse(ring([COLD]));
    const c = cfg();
    c.res.cold = 75;
    const rows = modRows(item, c, evaluateFit(item, c));
    expect(rows[1]).toMatchObject({ sell: "good", you: "bad" });
  });

  it("counts open spots, and says when nothing can be added", () => {
    expect(spots(parse(ring([LIFE, CHAOS, COLD])))).toMatchObject({
      prefixes: 2,
      suffixes: 1,
      locked: false,
    });
    expect(spots(parse(ring([LIFE], DOWN)))!.locked).toBe(true);
  });

  it("compares with the piece you wear", () => {
    const c = cfg([ring([LIFE]), ring([LIFE, COLD])]);
    const item = parse(ring([LIFE, CHAOS]));
    const fit = evaluateFit(item, c);
    expect(versusWorn(item, c, fit)).toEqual([
      { label: "Chaos res", was: 0, now: 20 },
    ]);
    expect(versusWorn(item, cfg(), evaluateFit(item, cfg()))).toEqual([]);
  });
});

describe("crafting to sell", () => {
  it("needs two good mods, room and an item that can change", () => {
    const go = (t: string) => craftToSell(parse(t), cost, 5, 20);
    expect(go(ring([LIFE, INT]))).toBeNull();
    expect(go(ring([LIFE, CHAOS], DOWN))).toBeNull();
    const c = go(ring([LIFE, CHAOS]))!;
    expect(c.has).toHaveLength(2);
    expect(c.chance).toBeGreaterThan(0);
    expect(c.chance).toBeLessThan(1);
    expect(c.most).toBeLessThanOrEqual(20);
    expect(c.breakEven).toBeGreaterThan(5 + c.cost / c.chance - 0.01);
    expect(c.after!).toBeGreaterThan(5);
    // no gain, no advice to spend
    expect(c.pays).toBe(c.profit! >= Math.max(1, 0.5 * c.cost));
    // it can't get a second life or chaos mod
    expect(c.wanted.map((w) => w.key)).not.toContain("life");
    expect(c.wanted.map((w) => w.key)).not.toContain("chaosRes");
  });

  it("only offers prefixes when the suffixes are full", () => {
    const c = craftToSell(parse(ring([LIFE, CHAOS, COLD, INT])), cost, 5, 20);
    expect(new Set(c!.wanted.map((w) => w.side))).toEqual(new Set(["p"]));
  });

  it("searches for the finished item with what it has plus one more", () => {
    const item = parse(ring([LIFE, CHAOS]));
    const c = craftToSell(item, cost, 5, 20)!;
    const body = finishedRequest(item, c, "securable")!;
    expect(body.query.stats[0].filters).toHaveLength(2);
    expect(body.query.stats[1]).toMatchObject({
      type: "count",
      value: { min: 1 },
    });
    expect(JSON.stringify(body)).not.toContain('"max"');
  });
});

describe("the tag's few words", () => {
  it("says craft on junk an orb could save, and names the first orb", () => {
    const c = cfg();
    const base = parse(
      ring([]).replace("Rare\nGloom Loop", "Normal").replace(/-+\n$/, ""),
    );
    const prices = { ...EX, "Orb of Transmutation": 0.1 };
    const all = (n: string) =>
      ({ "Orb of Augmentation": 0.1, ...prices })[n] ?? null;
    const advice = adviseCraft(base, evaluateFit(base, c), c, all, null);
    expect(craftFirst("CHECK", advice)).toBe(true);
    expect(craftFirst("KEEP", advice)).toBe(false);
    expect(craftWhy(advice!)).toMatch(
      /^Craft on it, works .*(Transmutation|Essence)/,
    );
  });

  const say = (text: string, worn: string[], ex: number[] = []) => {
    const c = cfg(worn);
    const item = parse(text);
    const fit = evaluateFit(item, c);
    const price = priceFromListings(
      ex.map((e, i) => ({ ex: e, seller: `s${i}` })),
    );
    const v = verdict(item, fit, price, null, 1);
    return {
      kind: v.kind,
      text: brief(v, fit, {
        thin: price?.trust === "thin",
        priced: price != null,
        searched: ex.length > 0,
        unidentified: false,
      }),
      craft: craftFirst(
        v.kind,
        adviseCraft(item, fit, c, cost, price?.list ?? null),
      ),
    };
  };
  it("stays short", () => {
    const keep = say(ring([LIFE, CHAOS, COLD]), [ring([INT]), ring([INT])]);
    expect(keep.kind).toBe("KEEP");
    expect(keep.text).toMatch(/^\+\d+% (cold|chaos), beats your left ring$/);
    const sell = say(
      ring([LIFE, CHAOS]),
      [ring([LIFE, CHAOS, COLD]), ring([LIFE, CHAOS, COLD])],
      [5, 5, 6, 6, 7, 7, 8, 8],
    );
    expect(sell.kind).toBe("SELL");
    expect(sell.craft).toBe(false);
    for (const s of [keep.text, sell.text]) {
      expect(s.length).toBeLessThanOrEqual(48);
    }
  });
});

describe("names in a list", () => {
  const text = ring([LIFE, CHAOS]);
  it("are whole, however the lines end", () => {
    for (const t of [text, text.replace(/\n/g, "\r\n")]) {
      expect(nameOf(parse(t))).toBe("Gloom Loop");
      expect(titleOf(parse(t))).toBe("Gloom Loop, Sapphire Ring");
      expect(mainMods(parse(t))).toEqual(
        expect.arrayContaining([
          "+82 to maximum Life",
          "+20% to Chaos Resistance",
        ]),
      );
    }
  });
  it("keep what a magic item is called", () => {
    const magic = `Item Class: Boots
Rarity: Magic
Sturdy Charmed Shoes of the Seal
--------
Item Level: 60
--------
{ Suffix Modifier "of the Seal" (Tier: 7) — Elemental, Cold, Resistance }
+12(11-15)% to Cold Resistance`;
    expect(titleOf(parse(magic.replace(/\n/g, "\r\n")))).toBe(
      "Sturdy Charmed Shoes of the Seal",
    );
  });
  it("never say the base twice", () => {
    const blank = `Item Class: Rings
Rarity: Rare
Sapphire Ring
--------
Item Level: 60
--------
Unidentified`;
    expect(titleOf(parse(blank))).toBe("Sapphire Ring, unidentified");
  });
});

describe("mods of what isn't gear", () => {
  const rows = (text: string) => {
    const item = parse(text);
    const cfg = defaultGloam();
    return modRows(item, cfg, evaluateFit(item, cfg));
  };
  it("rates a tablet's lines by what tablet buyers want", () => {
    const got = rows(`Item Class: Tablet
Rarity: Magic
Breeding Breach Tablet of Wombs
--------
Item Level: 80
--------
{ Implicit Modifier }
Adds an Otherworldy Breach to a Map
10 uses remaining
--------
{ Prefix Modifier "Breeding" }
7(4-10)% increased Pack Size in Map
{ Suffix Modifier "of Abundance" }
45(30-60)% increased Quantity of Wombgifts found in Map`);
    expect(got.map((r) => r.side)).toEqual(["implicit", "prefix", "suffix"]);
    const by = (side: string) => got.find((r) => r.side === side)!.sell;
    expect(by("prefix")).toBe("average");
    expect(by("suffix")).toBe("good");
    expect(by("implicit")).toBeNull();
  });
  it("gives a charm no rating, rather than a bad one", () => {
    const got = rows(`Item Class: Charms
Rarity: Magic
Sprouting Silver Charm
--------
Item Level: 80
--------
{ Implicit Modifier }
Used when you are affected by a Slow — Unscalable Value
--------
{ Prefix Modifier "Sprouting" (Tier: 5) — Charm, Life }
Recover 106(96-130) Life when Used`);
    expect(got.length).toBe(2);
    expect(got.every((r) => r.sell === null)).toBe(true);
    expect(rollLine(got)).toBe("");
  });
});
