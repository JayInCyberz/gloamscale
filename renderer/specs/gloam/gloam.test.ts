import { wearer } from "@/web/gloam/char-sheet";
import { takenIn } from "@/web/gloam/campaign";
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import {
  attrsOff,
  attrsShort,
  defaultGloam as freshGloam,
  evaluateFit,
  priceFromListings,
  scoreLine,
  scoreMods,
  priceFromAverage,
  readIn,
  toListPrice,
  verdict,
  wornFrom,
} from "@/web/gloam/build";
import { setTiers, topRoll } from "@/web/gloam/tiers";
import { advise, xpShare } from "@/web/gloam/xp";
import { build, GEAR, TAB, WAY } from "@/web/gloam/regex";
import {
  decodePob,
  rawCodeUrl,
  readCharacter,
  readPobItem,
  toClipboard,
  readTrees,
  settleRolls,
} from "@/web/gloam/pob";
import { suggest } from "@/web/gloam/suggest";
import { brief } from "@/web/gloam/sheet";
import {
  BASES,
  isBase,
  knownBases,
  filterDue,
  makeFilter,
  weaponsOf,
  MARK,
  movedSince,
  stepsOf,
  rankDrops,
  tiersFor,
} from "@/web/gloam/loot";
import { gemsIn, trashIn, uniqueBases } from "@/web/gloam/lean";
import {
  chain,
  countPoints,
  describe as about,
  emptyTree,
  inOrder,
  laneOf,
  mark,
  nearRes,
  bestNear,
  nearPoints,
  openTree,
  planTree,
  RawTree,
  resFrom,
  startOf,
  worthOf,
} from "@/web/gloam/tree";
import { buildRequest, EXPLICIT, tradeIdOf } from "@/web/gloam/shop";
import { FARMS, isStale, rankFarms, SOURCES, xpLimit } from "@/web/gloam/farms";
import { LINES, readTablet, readWaystone } from "@/web/gloam/maps";
import { reprice, rivals, tagFromNote } from "@/web/gloam/reprice";
import { hash, remember } from "@/web/gloam/history";
import { placeWindow } from "../../../main/src/windowing/place";
import { checked, forget, note, worth } from "@/web/gloam/checked";
import { itemKey, nameIn, placeTag, planFor } from "@/web/gloam/quick";
import { EMPTY, pace, stepRun } from "@/web/gloam/run-log";
import { CHAOS, DIV, EX, findFlips, marketsOf } from "@/web/gloam/flips";

/** a character with a cold and a chaos gap, setup behind it */
const defaultGloam = (): ReturnType<typeof freshGloam> => ({
  ...freshGloam(),
  setup: "done",
  res: { cold: 2, chaos: -15, lightning: null, fire: null },
});

const RING = `Item Class: Rings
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
{ Prefix Modifier "Robust" (Tier: 3) — Life }
+90(80-99) to maximum Life
{ Prefix Modifier "Humming" (Tier: 6) — Damage, Elemental, Lightning, Attack }
Adds 1(1-3) to 40(37-48) Lightning damage to Attacks
{ Suffix Modifier "of Exile" (Tier: 2) — Chaos, Resistance }
+20(20-23)% to Chaos Resistance
{ Suffix Modifier "of the Yeti" (Tier: 4) — Elemental, Cold, Resistance }
+30(26-30)% to Cold Resistance
--------
Note: ~b/o 5 exalted
`;
const asks = (...ex: number[]) =>
  ex.map((n, i) => ({ ex: n, seller: `s${i}` }));
const parse = (text: string) => {
  const r = parseClipboard(text);
  if (r.isErr()) throw new Error(JSON.stringify(r.error));
  return r.value;
};

beforeAll(() => {
  setTiers(JSON.parse(readFileSync("public/data/gloam/tiers.json", "utf8")));
});
beforeEach(async () => {
  setupTests();
  await init("en");
});

describe("build fit", () => {
  const BOOTS = (req: string) => `Item Class: Boots
Rarity: Rare
Storm Tread
Lizardscale Boots
--------
Evasion Rating: 210
--------
Requires: ${req}
--------
Item Level: 79
--------
{ Prefix Modifier "Hellion's" (Tier: 2) — Speed }
30% increased Movement Speed
{ Prefix Modifier "Robust" (Tier: 3) — Life }
+87(85-99) to maximum Life
{ Suffix Modifier "of the Yeti" (Tier: 1) — Elemental, Cold, Resistance }
+38(36-40)% to Cold Resistance
`;
  const DEX_RING = `Item Class: Rings
Rarity: Rare
Grim Coil
Sapphire Ring
--------
Requires: Level 52
--------
Item Level: 75
--------
{ Implicit Modifier — Elemental, Cold, Resistance }
+18(20-30)% to Cold Resistance (implicit)
--------
{ Prefix Modifier "Robust" (Tier: 4) — Life }
+68(60-69) to maximum Life
{ Suffix Modifier "of the Yeti" (Tier: 2) — Elemental, Cold, Resistance }
+34(31-35)% to Cold Resistance
{ Suffix Modifier "of the Lynx" (Tier: 4) — Attribute }
+22(21-24) to Dexterity
`;
  const wearer = () => {
    const cfg = freshGloam();
    cfg.level = 74;
    cfg.res = { cold: -26, fire: 22, lightning: 13, chaos: 0 };
    cfg.character = {
      importedAt: 0,
      level: 74,
      className: "Shadow",
      ascendancy: "",
      stats: { Str: 56, ReqStr: 5, Dex: 72, ReqDex: 98, Int: 33, ReqInt: 0 },
      skills: [],
      unread: [],
      geared: ["Boots", "Left ring", "Right ring"],
    };
    const dex = {
      text: "+8 to Dexterity",
      key: "dex",
      els: [],
      value: 8,
      quality: 0.3,
      demand: 1,
    };
    cfg.worn = [
      { slot: "Boots", name: "Rift Stride", mods: [], rarity: "Rare" },
      {
        slot: "Left ring",
        name: "Gold Ring",
        mods: [
          {
            ...dex,
            key: "life",
            text: "+90 to maximum Life",
            value: 90,
            quality: 1,
            demand: 3,
          },
        ],
        rarity: "Rare",
      },
      { slot: "Right ring", name: "Iron Ring", mods: [dex], rarity: "Magic" },
    ];
    return cfg;
  };
  it("says what you lack to wear a piece that beats yours", () => {
    const cfg = wearer();
    const item = parse(BOOTS("Level 60, 104 Dex"));
    const fit = evaluateFit(item, cfg);
    expect(fit.upgrade).toBe(true);
    expect(fit.lacks).toEqual([{ name: "Dexterity", more: 32 }]);
    const v = verdict(item, fit, null, null, 1);
    expect(v.kind).toBe("KEEP");
    expect(v.why).toContain(
      "It needs 104 Dexterity, and you have 72, so 32 more Dexterity first.",
    );
    expect(
      brief(v, fit, {
        thin: false,
        priced: false,
        searched: true,
        unidentified: false,
      }),
    ).toBe("+38% cold, beats your boots, once you have 32 more Dexterity");
    const later = evaluateFit(parse(BOOTS("Level 80")), cfg);
    expect(later.wear).toBe("It needs level 80, and you are 74.");
    expect(
      evaluateFit(parse(BOOTS("Level 60, 70 Dex")), cfg).wear,
    ).toBeUndefined();
  });
  it("says what a piece does to the attributes you need", () => {
    const cfg = wearer();
    const fit = evaluateFit(parse(DEX_RING), cfg);
    expect(fit.slot).toBe("Right ring");
    // 72, less the 8 of the ring it replaces, plus its own 22
    expect(fit.wear).toBe(
      "With it on you have 86 of the 98 Dexterity you need, 12 short.",
    );
    cfg.character!.stats.ReqDex = 80;
    expect(evaluateFit(parse(DEX_RING), cfg).wear).toMatch(
      /have the 80 Dexterity you need, so what was switched off works again/,
    );
    // a piece that takes Dexterity away from a build that had just enough
    cfg.character!.stats.ReqDex = 70;
    const plain = parse(
      DEX_RING.replace(/\{ Suffix Modifier "of the Lynx"[^\n]*\n[^\n]*\n/, ""),
    );
    expect(evaluateFit(plain, cfg).wear).toBe(
      "With it on you have 64 Dexterity, 6 short of the 70 you need, so something you use switches off.",
    );
  });
  it("adds up resistances from implicit and explicit mods", () => {
    const fit = evaluateFit(parse(RING), defaultGloam());
    expect(fit.res).toEqual([
      { el: "cold", now: 2, after: 57, gain: 55 },
      { el: "chaos", now: -15, after: 5, gain: 20 },
    ]);
    expect(fit.upgrade).toBe(true);
    expect(fit.carrying.join()).toContain("Chaos res T2");
  });
  it("knows added damage on jewellery", () => {
    const mod = scoreMods(parse(RING)).find((m) => m.key === "flatLight");
    expect(mod?.value).toBe(20.5);
  });
  it("gives nothing for less of what you want", () => {
    const line = (value: number) =>
      scoreLine("Daggers", true, "#% increased Physical Damage", value, {
        line: "x",
        shown: "x",
        second: false,
      }).quality;
    expect(line(-100)).toBe(0);
    expect(line(100)).toBeGreaterThan(0.5);
  });
  it("leaves a unique on when it can take the place of a rare", () => {
    const item = parse(RING);
    const [first] = scoreMods(item);
    const cfg = defaultGloam();
    cfg.worn = [
      { slot: "Left ring", name: "u", mods: [], rarity: "Unique" },
      { slot: "Right ring", name: "r", mods: [first], rarity: "Rare" },
    ];
    expect(evaluateFit(item, cfg).slot).toBe("Right ring");
    cfg.worn[1].rarity = "Unique";
    expect(evaluateFit(item, cfg).slot).toBe("Left ring");
  });
  it("knows the piece you wear, and compares it with nothing else", () => {
    const item = parse(RING);
    const cfg = defaultGloam();
    cfg.worn = [
      { slot: "Left ring", name: "x", mods: [], rarity: "Rare" },
      { ...wornFrom(item, "Right ring") },
    ];
    expect(evaluateFit(item, cfg)).toMatchObject({
      slot: "Right ring",
      own: true,
      upgrade: false,
    });
  });
  it("compares with the worn piece and never calls the same item an upgrade", () => {
    const item = parse(RING);
    const cfg = defaultGloam();
    cfg.worn = [{ slot: "Left ring", name: "x", mods: scoreMods(item) }];
    const fit = evaluateFit(item, cfg);
    expect(fit.res).toEqual([]);
    expect(fit.upgrade).toBe(false);
    expect(fit.score).toBe(fit.wornScore);
  });
  it("ignores resistance past the cap", () => {
    const cfg = defaultGloam();
    const before = evaluateFit(parse(RING), cfg).score;
    cfg.res.cold = 75;
    expect(evaluateFit(parse(RING), cfg).score).toBeLessThan(before);
  });
});

describe("mods buyers want that had no name", () => {
  const line = (cls: string, weapon: boolean, ref: string, value: number) =>
    scoreLine(cls, weapon, ref, value, {
      line: ref,
      shown: ref,
      second: false,
    });
  it("counts another Shade, spell crit damage, bow damage and block", () => {
    const shade = line("Daggers", true, "# to Shade Limit", 1);
    expect(shade.key).toBe("darkness");
    const wand = line(
      "Wands",
      true,
      "#% increased Critical Spell Damage Bonus",
      38,
    );
    expect(wand.key).toBe("critDamage");
    const quiver = line(
      "Quivers",
      false,
      "#% increased Damage with Bow Skills",
      44,
    );
    const block = line("Tower Shields", false, "#% increased Block chance", 29);
    for (const m of [shade, wand, quiver, block])
      expect(m.demand * m.quality).toBeGreaterThan(2.5);
  });
});

describe("verdict", () => {
  it("reads price tags", () => {
    const toEx = (n: number, c: string) => (c === "divine" ? n * 300 : n);
    expect(tagFromNote("~b/o 5 exalted", toEx)?.ex).toBe(5);
    expect(tagFromNote("~price 1/2 divine", toEx)?.ex).toBe(150);
    expect(tagFromNote(undefined, toEx)).toBe(null);
  });
  it("follows listings", () => {
    const item = parse(RING);
    const fit = evaluateFit(item, defaultGloam());
    const none = { ...fit, upgrade: false };
    const price = priceFromListings(asks(10, 12, 14, 300))!;
    expect(price).toMatchObject({ low: 10, count: 3 });
    // beats what you wear; without knowing that, only the price speaks for it
    const sure = { ...fit, upgrade: true, blind: false };
    expect(verdict(item, sure, price, 5, 1).kind).toBe("BUY");
    const blind = { ...fit, upgrade: true, blind: true };
    expect(verdict(item, blind, price, 5, 1).kind).toBe("FLIP");
    expect(verdict(item, blind, price, 12, 1)).toMatchObject({
      kind: "CHECK",
      why: expect.stringMatching(/^A fair price, .* before you buy\.$/),
    });
    expect(verdict(item, none, price, 5, 1).kind).toBe("FLIP");
    expect(verdict(item, none, price, 13, 1).kind).toBe("PASS");
    expect(verdict(item, none, price, null, 1).kind).toBe("SELL");
    expect(
      verdict(
        item,
        none,
        priceFromListings(asks(...Array(8).fill(0.2))),
        null,
        1,
      ).kind,
    ).toBe("SKIP");
  });
  it("says to hold it against yours when it mends what you lack", () => {
    const item = parse(RING);
    const res = [
      { el: "cold" as const, now: 41, after: 68, gain: 27 },
      { el: "lightning" as const, now: 2, after: 24, gain: 22 },
    ];
    const fit = {
      ...evaluateFit(item, defaultGloam()),
      upgrade: true,
      wornScore: null,
      slot: "Left ring",
      res,
    };
    const price = priceFromListings(asks(10, 12, 14))!;
    const v = verdict(item, fit, price, null, 1);
    expect(v.kind).toBe("SELL");
    expect(v.why).toBe(
      "It gives +22% lightning, and you have 2%. Hold it against your left ring first. If yours is better, sell this one.",
    );
    // too cheap to list is no reason to leave it
    const cheap = priceFromListings(asks(...Array(8).fill(0.2)));
    expect(verdict(item, fit, cheap, null, 1).kind).toBe("CHECK");
    // no resistance to name, yet good enough to wear
    expect(verdict(item, { ...fit, res: [] }, price, null, 1).why).toMatch(
      /^It suits your build well\. Hold it against your left ring first/,
    );
    // your own is known: as before
    expect(
      verdict(item, { ...fit, wornScore: 9, blind: false }, cheap, null, 1).why,
    ).not.toMatch(/Hold it/);
  });
  it("keeps what fills a slot known to be empty", () => {
    const item = parse(RING);
    const c = defaultGloam();
    c.character = {
      importedAt: 0,
      level: 80,
      className: "Shadow",
      ascendancy: "",
      stats: {},
      skills: [],
      unread: [],
      geared: ["Left ring"],
    };
    c.worn = [{ ...wornFrom(item, "Left ring"), name: "Other", text: "" }];
    const fit = evaluateFit(item, c);
    expect(fit).toMatchObject({ slot: "Right ring", blind: false, own: false });
    expect(
      verdict(item, { ...fit, upgrade: true }, null, null, 1),
    ).toMatchObject({
      kind: "KEEP",
      why: expect.stringContaining("nothing as your right ring"),
    });
    // read in long ago, nobody knows what was empty
    delete c.character.geared;
    expect(evaluateFit(item, c).slot).toBe("Left ring");
  });
});

describe("xp", () => {
  it("full XP inside the band only", () => {
    expect(xpShare(70, 77)).toBe(1);
    expect(xpShare(70, 78)).toBeLessThan(1);
    expect(xpShare(70, 62)).toBeLessThan(1);
    expect(advise(20).text).toContain("campaign");
    expect(advise(70).text).toBe("Run tier 13. Full XP starts at tier 1.");
    expect(advise(99).text).toContain("16");
    // no advice to run what can't be opened yet
    expect(advise(99, 10).text).not.toContain("16");
    expect(advise(70, 10).text).toBe("Run tier 10. Full XP starts at tier 1.");
    // a death costs more than a higher tier brings
    const res = { fire: 22, cold: -26, lightning: 13, chaos: 0 };
    expect(advise(74, 10, xpLimit(res)).text).toBe(
      "Run tier 5 until cold, lightning and fire are at 50%. Full XP starts at tier 3.",
    );
    const near = { fire: 75, cold: 60, lightning: 75, chaos: -60 };
    expect(advise(80, 16, xpLimit(near)).text).toMatch(
      /^Run tier 10 until cold is at 75%/,
    );
    const capped = { ...near, cold: 75 };
    expect(xpLimit(capped)).toBeNull();
    // at a high level the lowest tier with full XP is as low as it goes
    expect(advise(92, 16, xpLimit(res)).text).not.toContain("tier 5 ");
  });
});

describe("regex", () => {
  const matches = (text: string, line: string) =>
    [...text.matchAll(/"(!?)([^"]+)"/g)].every(
      ([, not, re]) => new RegExp(re, "i").test(line) !== Boolean(not),
    );
  it("respects minimums", () => {
    const { text } = build(GEAR, [
      { group: "Resistance", label: "Cold", min: 20 },
    ]);
    expect(matches(text, "+19% to Cold Resistance")).toBe(false);
    expect(matches(text, "+20% to Cold Resistance")).toBe(true);
    expect(matches(text, "+41% to Cold Resistance")).toBe(true);
  });
  it("hides bad waystones", () => {
    const { text } = build(WAY, [
      { group: "Hide", label: "Extra chaos damage" },
    ]);
    expect(matches(text, "Monsters deal 20% of Damage as Extra Chaos")).toBe(
      false,
    );
  });
});

describe("flips", () => {
  const V = "Metadata/Items/Currency/CurrencyRemoveMod";
  const mk = (a: string, b: string, va: number, vb: number) => ({
    league: "L",
    market_pair: [a, b] as [string, string],
    volume_traded: { [a]: va, [b]: vb },
  });
  const hour = (chaos: number) =>
    marketsOf(
      {
        markets: [
          mk(DIV, EX, 1000, 300000),
          mk(CHAOS, EX, 20000, 250000),
          mk(V, EX, 2000, 200000),
          mk(V, CHAOS, 1500, 1500 * chaos),
        ],
      },
      "L",
    );
  it("needs the gap in two hours", () => {
    expect(findFlips([hour(9.6), hour(8)], {})).toHaveLength(0);
    const [f] = findFlips([hour(9.6), hour(9.6)], { [V]: "Orb of Annulment" });
    expect(f).toMatchObject({
      name: "Orb of Annulment",
      buy: "exalted",
      sell: "chaos",
      held: 2,
    });
    expect(f.profit).toBeCloseTo(0.2);
  });
  it("believes a gap of more than 100% once it was there in three", () => {
    const wide = hour(24);
    expect(findFlips([wide, wide, hour(8), hour(8)], {})).toHaveLength(0);
    expect(findFlips([wide, wide, hour(8), wide], {})[0].profit).toBeCloseTo(2);
  });
});

describe("a price to list at", () => {
  it("sits among the cheapest", () => {
    const p = priceFromListings(asks(10, 11, 12, 13, 14, 15, 16, 17))!;
    expect(p).toMatchObject({ list: 11, quick: 9, trust: "good", skipped: 0 });
  });
  it("never asks more than a better one costs", () => {
    // the dear ones used to pull it up to twice the cheapest
    const p = priceFromListings([
      { ex: 1, seller: "a", asGood: true, like: 1, instant: true, age: 5 },
      { ex: 125, seller: "b", asGood: true, like: 1, instant: true, age: 5 },
      { ex: 130, seller: "c", asGood: true, like: 1, instant: true, age: 5 },
    ])!;
    expect(p.list).toBe(1);
  });
  it("counts near copies more than cousins", () => {
    const p = priceFromListings([
      ...[1, 1, 1, 2].map((ex, i) => ({
        ex,
        seller: `c${i}`,
        asGood: false,
        like: 0.4,
      })),
      ...[20, 22].map((ex, i) => ({
        ex,
        seller: `n${i}`,
        asGood: true,
        like: 1,
      })),
    ])!;
    expect(p.list).toBeGreaterThan(4);
  });
  it("leaves out bait far under the rest", () => {
    const p = priceFromListings(asks(1, 20, 21, 22, 24, 25))!;
    expect(p).toMatchObject({ low: 20, skipped: 1 });
  });
  it("counts each seller once", () => {
    const same = [1, 2, 3].map((n) => ({ ex: 10 + n, seller: "one" }));
    expect(priceFromListings(same)).toMatchObject({ count: 1, trust: "thin" });
  });
  it("looks at the past 24 hours only", () => {
    const old = asks(10, 10, 10, 11, 12).map((l) => ({ ...l, age: 25 }));
    expect(priceFromListings(old)).toBe(null);
    const mixed = [...old, { ex: 50, seller: "new", age: 3 }];
    const p = priceFromListings(mixed)!;
    // a little under, for the hours it sat
    expect(p.list).toBeCloseTo(44.3, 1);
    expect(p.count).toBe(1);
  });
  it("takes a cheap one that can be bought on the spot for real", () => {
    const real = asks(1, 20, 21, 22, 24, 25).map((l) => ({
      ...l,
      instant: true,
      age: 6,
    }));
    expect(priceFromListings(real)).toMatchObject({ skipped: 0, list: 1 });
  });
  it("does not send a decent item to its end on thin evidence", () => {
    const item = parse(RING);
    const fit = { ...evaluateFit(item, defaultGloam()), upgrade: false };
    const few = priceFromListings(asks(0.2, 0.3));
    expect(verdict(item, fit, few, null, 1).kind).toBe("SELL");
    expect(verdict(item, fit, null, null, 1).kind).not.toBe("SKIP");
    // searched, and nobody has one like it
    expect(verdict(item, fit, null, null, 1, true).kind).toBe("SELL");
    expect(verdict(item, { ...fit, market: 5 }, null, null, 1, true).kind).toBe(
      "SKIP",
    );
  });
  it("does not trust a search that ignored the mods", () => {
    const eight = asks(10, 11, 12, 13, 14, 15, 16, 17);
    expect(priceFromListings(eight, 0)!.trust).toBe("thin");
  });
  it("rounds to what the game accepts", () => {
    // rates like those of 18 December 2026
    const rates = { chaos: 14.5, divine: 268 };
    const at = (ex: number, r: Parameters<typeof toListPrice>[1] = rates) => {
      const { amount, currency } = toListPrice(ex, r);
      return `${amount} ${currency}`;
    };
    expect(at(12.4)).toBe("12 exalted");
    expect(at(43)).toBe("3 chaos");
    expect(at(52)).toBe("52 exalted"); // 3.6 chaos would be 11% off
    expect(at(200)).toBe("14 chaos");
    expect(at(262)).toBe("1 divine");
    expect(at(400)).toBe("28 chaos"); // no half divines
    expect(at(1500)).toBe("6 divine");
    // the rates decide, not fixed cutoffs
    expect(at(200, { chaos: 40, divine: 700 })).toBe("5 chaos");
    expect(at(200, { chaos: 0.8, divine: 200 })).toBe("1 divine");
    expect(at(200, { chaos: 0.8, divine: 900 })).toBe("200 exalted");
    // no rates loaded
    expect(at(200, { chaos: null, divine: null })).toBe("200 exalted");
    expect(at(0.2, { chaos: null, divine: null })).toBe("1 exalted");
    expect(readIn(72, rates).coin).toBe("exalted");
    expect(readIn(73, rates).coin).toBe("chaos");
    expect(readIn(260, rates).coin).toBe("divine");
  });
});

describe("things the lists lack", () => {
  const coin = (name: string) =>
    `Item Class: Stackable Currency\nRarity: Currency\n${name}\n--------\nStack Size: 1/10`;
  it("reads what the exchange trades", () => {
    for (const name of [
      "Starlit Ore",
      "Mark of Silas",
      "Lesser Charging Rune",
      "Thaumaturgic Flux (Level 6)",
      "Zarokh's Reliquary Key: Blessed Bonds",
    ])
      expect(parseClipboard(coin(name)).isOk(), name).toBe(true);
  });
  it("names an item it doesn't know", () => {
    const read = parseClipboard(coin("Orb of Tomorrow"));
    expect(read._unsafeUnwrapErr()).toBe("item.unknown");
    expect(nameIn(coin("Orb of Tomorrow"))).toBe("Orb of Tomorrow");
    expect(nameIn("hello")).toBe("");
  });
});

describe("checked list", () => {
  it("adds up what is worth selling, once per item", () => {
    checked.value = [];
    const ring = parse(RING);
    const avg = priceFromAverage(4);
    note(ring, "List it", { ...avg, source: "listings", list: 10 });
    note(ring, "Check", null); // a later guess keeps the real price
    expect(checked.value).toHaveLength(1);
    expect(worth.value).toEqual({ count: 1, ex: 10 });
    forget(itemKey(ring));
    expect(worth.value.count).toBe(0);
  });
});

describe("repricing your own listings", () => {
  const rates = { chaos: 14.5, divine: 268 };
  const tag = (amount: number) => ({
    amount,
    currency: "chaos",
    ex: amount * 14.5,
  });
  const price = { ...priceFromAverage(1), source: "listings" as const };
  const others = [60, 75, 80, 90].map((ex, i) => ({ ex, seller: `S${i}` }));

  it("says what to change the tag to", () => {
    const at = (amount: number, list: number) =>
      reprice(tag(amount), { ...price, list }, others, rates).label;
    expect(at(8, 73)).toBe("Lower to 5 chaos");
    expect(at(5, 73)).toBe("Leave the price");
    expect(at(5, 145)).toBe("Raise to 10 chaos");
    expect(reprice(tag(8), null, [], rates).move).toBe("unknown");
  });
  it("counts sellers, not listings", () => {
    const twice = [...others, { ex: 70, seller: "S0" }];
    expect(reprice(tag(5), { ...price, list: 73 }, twice, rates).why).toBe(
      "1 of 4 sellers is cheaper.",
    );
  });
  it("acts only on a wide gap when there is little to compare", () => {
    const thin = { ...price, list: 73, trust: "thin" as const };
    expect(reprice(tag(6), thin, others, rates).move).toBe("leave");
  });
  it("leaves your own listing out", () => {
    const row = (priceAmount: number, isMine = false) => ({
      priceAmount,
      priceCurrency: "chaos",
      isMine,
      accountName: "x",
    });
    const all = [row(4), row(8), row(8)];
    expect(rivals(all, tag(8))).toHaveLength(2); // one of the two is yours
    expect(rivals(all, null)).toHaveLength(3);
    // the account name is known: nothing to guess
    expect(rivals([row(4), row(8), row(8, true)], tag(8))).toHaveLength(2);
  });
  it("a new price tag is still the same item", () => {
    const bare = RING.replace(/\n-+\nNote: .*\n?/, "\n");
    expect(bare).not.toContain("Note");
    const a = parse(`${bare.trimEnd()}\n--------\nNote: ~price 8 chaos\n`);
    const b = parse(RING);
    expect(a.note).toBe("~price 8 chaos");
    expect(itemKey(a)).toBe(itemKey(parse(bare)));
    expect(itemKey(b)).toBe(itemKey(a));
  });
  it("remembers the price from an earlier day, not from a minute ago", () => {
    const H = 36e5;
    let list = remember([], "k", 100, 0);
    list = remember(list, "k", 90, 60_000);
    expect(list[0].before).toBeUndefined();
    list = remember(list, "k", 80, 30 * H);
    list = remember(list, "k", 81, 30 * H + 1000);
    expect(list).toHaveLength(1);
    expect(list[0].before).toEqual({ ex: 90, at: 60_000 });
    expect(hash("a")).not.toBe(hash("b"));
  });
});

describe("price window placement", () => {
  const main = { x: 0, y: 0, width: 2560, height: 1400 };
  const left = { x: -1920, y: 100, width: 1920, height: 1040 };
  it("starts on the screen without the game", () => {
    expect(placeWindow(null, [main, left], main)).toMatchObject({ x: -1880 });
    expect(placeWindow(null, [main], main).x).toBe(2560 - 380 - 20);
  });
  it("comes back where it was, or moves when that screen is gone", () => {
    const saved = { x: -900, y: 200, width: 400, height: 800 };
    expect(placeWindow(saved, [main, left], main)).toEqual(saved);
    const moved = placeWindow(saved, [main], main);
    expect(moved).toMatchObject({ x: 2140, y: 40, width: 400 });
    // a smaller scale of the same screen
    const small = { ...left, height: 600 };
    expect(placeWindow(saved, [main, small], main).height).toBe(600);
  });
});

// Both codes were written by Path of Building 0.28.1 itself, from made-up gear.
const pob = (name: string) =>
  readFileSync(`specs/gloam/pob-${name}.txt`, "utf8");

describe("path of building", () => {
  it("reads stats, gear and skills", async () => {
    const c = await readCharacter(pob("import"));
    expect(c.info).toMatchObject({
      level: 74,
      ascendancy: "Assassin",
      unread: [],
    });
    expect(c.res).toEqual({ cold: -26, chaos: 0, lightning: 13, fire: 22 });
    expect(c.gear).toHaveLength(11);
    expect(
      c.info.skills.map((s) => [s.name, s.level, s.supports.length]),
    ).toEqual([
      ["Eclipse", 16, 1],
      ["Whirling Blades", 11, 3],
      ["Shadow Assault", 18, 2],
    ]);
    const dagger = wornFrom(c.gear[0].item, c.gear[0].slot, c.gear[0]);
    expect(dagger.name).toBe("Dread Bite");
    expect(dagger.sockets?.empty).toBe(2);
    expect(dagger.mods[0].text).toBe("Adds 12 to 21 Physical Damage");
  });
  it("reads pieces that only a few characters wear", () => {
    const base = (raw: string) => {
      const item = parseClipboard(toClipboard(readPobItem(raw)!)!);
      return item._unsafeUnwrap().info.refName;
    };
    const rest = "\nItem Level: 80\nLevelReq: 0\nImplicits: 0\n";
    expect(
      base(
        `Rarity: RARE\nPlague Hold\nFists of Stone${rest}+22% to Fire Resistance`,
      ),
    ).toBe("Fists of Stone");
    expect(
      base(`Rarity: NORMAL\nExceptional Runeforged Warlord Cuirass${rest}`),
    ).toBe("Runeforged Warlord Cuirass");
  });
  it("reads items it wrote from known affixes", async () => {
    const [ring] = (await readCharacter(pob("crafted"))).gear;
    const worn = wornFrom(ring.item, ring.slot, ring);
    expect(worn.open).toEqual({ prefixes: 2, suffixes: 1 });
    expect(worn.mods.map((m) => m.text)).toEqual([
      "+10% to Chaos Resistance",
      "+108 to maximum Life",
      "+24% to Cold Resistance",
      "+10% to Chaos Resistance",
    ]);
  });
  it("settles rolls in every way they are written", () => {
    expect(settleRolls("{range:0.5}+(20-30)% to Cold Resistance")).toBe(
      "+25% to Cold Resistance",
    );
    expect(settleRolls("{prefix}+107(100-119) to maximum Life")).toBe(
      "+107 to maximum Life",
    );
    expect(settleRolls("{range:1}Adds (1-3) to (37-48) Cold Damage")).toBe(
      "Adds 3 to 48 Cold Damage",
    );
  });
  it("says what is wrong with a bad paste", async () => {
    await expect(decodePob("hello")).rejects.toThrow(
      "not a Path of Building code",
    );
    await expect(decodePob(pob("import").slice(0, 900))).rejects.toThrow(
      "cut off",
    );
    await expect(
      decodePob("<PathOfBuilding></PathOfBuilding>"),
    ).rejects.toThrow("Path of Exile 1");
  });
  it("knows share links", () => {
    expect(rawCodeUrl("https://pobb.in/AbC-1_2")).toBe("pobb.in/pob/AbC-1_2");
    expect(rawCodeUrl("https://evil.example/pobb.in/x")).toBe(null);
  });
});

describe("a code without the campaign's bonuses", () => {
  const quests = (on: boolean) =>
    Array.from(
      { length: 9 },
      (_, i) => `<Input boolean="${on && !i}" name="questAct ${i}"/>`,
    ).join("");
  const read = async (more: string, level = 74) =>
    readCharacter(
      (await decodePob(pob("import")))
        .replace('<ConfigSet id="1">', `$&${more}`)
        .replace('level="74"', `level="${level}"`),
    );
  it("gets them added when all are switched off, and says so", async () => {
    const as = await read("");
    const got = await read(quests(false));
    expect(got.res.cold! - as.res.cold!).toBe(10);
    expect(got.res.chaos).toBe(as.res.chaos);
    expect(got.info.stats.Spirit - as.info.stats.Spirit).toBe(100);
    expect(got.info.bonuses).toBe(true);
  });
  it("is left alone when one is on, or in the campaign", async () => {
    for (const [c, as] of [
      [await read(quests(true)), await read("")],
      [await read(quests(false), 40), await read("", 40)],
    ]) {
      expect(c.res).toEqual(as.res);
      expect(c.info.bonuses).toBeUndefined();
    }
  });
});

describe("a campaign code that names no resistance penalty", () => {
  const read = async (more: string, level: number) =>
    readCharacter(
      (await decodePob(pob("import")))
        .replace('<ConfigSet id="1">', `$&${more}`)
        .replace('level="74"', `level="${level}"`),
    );
  it("counts the one for its act, not the endgame's", async () => {
    const end = await read("", 74);
    const act3 = await read("", 40);
    // 22% fire with the endgame's 60%, 62% with act 3's 20%
    expect(act3.res.fire! - end.res.fire!).toBe(40);
    expect(act3.res.cold! - end.res.cold!).toBe(40);
    expect(act3.res.chaos).toBe(end.res.chaos);
    expect(act3.info.penalty).toBe(-20);
    expect((await read("", 1)).res.fire! - end.res.fire!).toBe(60);
    expect(end.info.penalty).toBeUndefined();
  });
  it("keeps the one the code names", async () => {
    const own = await read(
      '<Input name="resistancePenalty" number="-60"/>',
      40,
    );
    expect(own.res).toEqual((await read("", 74)).res);
    expect(own.info.penalty).toBeUndefined();
  });
});

it("ticks the campaign bonuses that the tree says you took", () => {
  expect(takenIn([1, 34570, 55625])).toEqual(["beira", "blight"]);
  expect(takenIn([1, 44745])).toEqual(["boon-vorana"]);
  expect(takenIn([1, 2])).toEqual([]);
});

describe("what to fix first", () => {
  const load = async () => {
    const c = await readCharacter(pob("import"));
    const cfg = defaultGloam();
    cfg.character = c.info;
    Object.assign(cfg.res, c.res);
    cfg.worn = c.gear.map((g) => wornFrom(g.item, g.slot, g));
    return cfg;
  };
  it("asks for quality only where it helps, with the right orb", async () => {
    const cfg = await load();
    const why = (category: string, slot = "Set I main hand") =>
      suggest({
        ...cfg,
        worn: [{ slot, base: "x", quality: 0, category, mods: [] } as never],
      }).find((s) => s.id === "quality")?.why;
    expect(why("Staff")).toBeUndefined();
    expect(why("Dagger")).toContain("Whetstones for weapons");
    expect(why("Dagger")).not.toContain("Scraps");
  });
  it("starts with the lowest resistance, keeps uniques, and wastes no rune", async () => {
    const steps = suggest(await load());
    const gear = steps.filter((s) => s.group === "gear");
    expect(gear[0].want!.slot).toBe("Right ring");
    expect(gear[0].want!.must[0].key).toBe("lightRes");
    expect(gear.some((s) => s.want!.slot === "Belt")).toBe(false);
    const runes = steps.filter((s) => s.id.startsWith("rune-"));
    expect(runes.length).toBeGreaterThan(0);
    for (const g of gear) {
      expect(runes.some((r) => r.id.includes(g.want!.slot))).toBe(false);
    }
    expect(steps.map((s) => s.title)).toContain(
      "Raise Whirling Blades to level 17",
    );
  });
  it("sends you for the rune that is cheap now, never over budget", async () => {
    const cfg = await load();
    const PRICES: Record<string, number> = {
      "Glacial Rune": 4.4,
      "Greater Glacial Rune": 0.44,
      "Perfect Glacial Rune": 655,
      "Storm Rune": 4.5,
      "Soul Core of Tacati": 83,
    };
    const buys = suggest(cfg, (n) => PRICES[n] ?? null).flatMap((s) =>
      s.id.startsWith("rune-") ? [s.buy] : [],
    );
    expect(buys).toContain("Greater Glacial Rune");
    expect(buys).not.toContain("Glacial Rune");
    expect(buys).not.toContain("Perfect Glacial Rune");
    expect(buys).not.toContain("Soul Core of Tacati");
    // nothing known about prices: the size that is usually cheap
    expect(suggest(cfg).map((s) => s.buy)).toContain("Greater Glacial Rune");
  });
  it("adds up from one step to the next", async () => {
    const cfg = await load();
    let cold = cfg.res.cold;
    for (const s of suggest(cfg)) {
      const g = s.gains.find((g) => g.el === "cold");
      if (!g) continue;
      expect(g.from).toBe(cold);
      cold = g.to;
    }
    expect(cold).toBeGreaterThan(30);
  });
  it("only searches for mods that slot can roll", async () => {
    const cfg = await load();
    const seen = new Set<string>();
    // drop one piece after the other, so that every slot comes up
    for (const slot of [null, ...cfg.worn.map((w) => w.slot)]) {
      const worn = cfg.worn.filter((w) => w.slot !== slot);
      for (const { want } of suggest({ ...cfg, worn })) {
        if (!want) continue;
        seen.add(want.slot);
        for (const s of [...want.must, ...want.any]) {
          expect(tradeIdOf(s.key)).toMatch(/^(pseudo|explicit)\./);
          const line = EXPLICIT[s.key]?.replace("#", String(s.min));
          const cls = want.category === "Boots" ? "Boots" : `${want.category}s`;
          if (line)
            expect([line, topRoll(cls, line)! >= s.min]).toEqual([line, true]);
        }
      }
    }
    expect(seen).toContain("Set I off hand");
    expect(seen).toContain("Boots");
  });
  it("asks the trade site for gear you can wear and afford", async () => {
    const cfg = await load();
    const want = suggest(cfg).find((s) => s.group === "gear")!.want!;
    const { query } = buildRequest(want, 20, cfg.character, "securable");
    expect(query.stats[0].filters[0]).toEqual({
      id: "pseudo.pseudo_total_lightning_resistance",
      value: { min: 20 },
    });
    expect(query.stats[1]).toMatchObject({ type: "count", value: { min: 1 } });
    expect(query.filters).toMatchObject({
      type_filters: { filters: { category: { option: "accessory.ring" } } },
      trade_filters: { filters: { price: { max: 20 } } },
      req_filters: { filters: { lvl: { max: 74 }, dex: { max: 72 } } },
    });
    // one base, whatever mods it has
    const any = { ...want, must: [], any: [], anyMin: 0, base: "Ruby Ring" };
    const plain = buildRequest(any, 20, cfg.character, "securable").query;
    expect(plain).toMatchObject({
      type: "Ruby Ring",
      stats: [{ type: "and", filters: [] }],
    });
    expect(query).not.toHaveProperty("type");
    // the ring it replaces gives 8 Dexterity, which goes with it
    expect(want.slot).toBe("Right ring");
    const off = buildRequest(want, 20, cfg.character, "securable", cfg.worn);
    expect(off.query.filters.req_filters).toMatchObject({
      filters: { lvl: { max: 74 }, dex: { max: 64 } },
    });
    expect(attrsOff(cfg.worn, "Right ring")).toEqual({
      str: 0,
      dex: 8,
      int: 0,
    });
    expect(
      attrsShort({ dex: 104, int: 50 }, cfg.character!.stats, [
        { text: "", key: "dex", els: [], value: 8, quality: 1, demand: 1 },
      ]),
    ).toEqual([
      { name: "Dexterity", need: 104, have: 64, more: 40 },
      { name: "Intelligence", need: 50, have: 33, more: 17 },
    ]);
    // without a build code, the panel's level and attributes do as well
    const bare = freshGloam();
    bare.level = 84;
    bare.panelStats = { Life: 1275 };
    expect(wearer(bare)).toBe(null);
    bare.panelStats = { Life: 1275, Str: 49, Dex: 223, Int: 111 };
    expect(
      buildRequest(want, 20, wearer(bare), "securable").query.filters
        .req_filters,
    ).toMatchObject({
      filters: { lvl: { max: 84 }, str: { max: 49 }, dex: { max: 223 } },
    });
    // attributes nobody read in are unknown, not zero
    expect(attrsShort({ dex: 104, int: 50 }, { Life: 1800 })).toEqual([]);
  });
});

const WAYSTONE = (
  lines: string,
  revives = 0,
  tier = 15,
) => `Item Class: Waystones
Rarity: Rare
Grim Path
Waystone (Tier ${tier})
--------
Monster Level: ${64 + tier}
Revives Available: ${revives} (augmented)
--------
Item Level: 80
--------
${lines}
--------
Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.
`;
const TABLET = (
  type: string,
  adds: string,
  lines: string,
  uses = 10,
) => `Item Class: Tablet
Rarity: Magic
Test ${type} Tablet
--------
Item Level: 80
--------
{ Implicit Modifier }
${adds}
${uses} uses remaining
--------
${lines}
--------
Can be used in a personal Map Device to add modifiers to a Map.
`;

describe("farms and tablets", () => {
  const toEx = (n: number, c: string) =>
    n * ({ exalted: 1, chaos: 12, divine: 300 } as Record<string, number>)[c];
  const mine = { cold: 2, chaos: -15, lightning: null, fire: null };

  it("only offers what level, resistances and budget allow", () => {
    const picks = rankFarms({ tier: 15, res: mine, budgetEx: 20, toEx });
    const now = picks.filter((p) => !p.blockers.length).map((p) => p.farm.id);
    expect(now).toEqual(["essence", "expedition-chests"]);
    const abyss = picks.find((p) => p.farm.id === "abyss-depths")!;
    expect(abyss.blockers).toEqual(["50% cold res", "a bigger budget"]);
    const ritual = picks.find((p) => p.farm.id === "ritual")!;
    expect(ritual.blockers).toContain("75% cold res");
    expect(ritual.blockers).toContain("0% chaos res");
  });
  it("opens everything for a finished character, best first", () => {
    const res = { cold: 75, chaos: 40, lightning: 75, fire: 75 };
    // 21.2 exalted to start isn't out of reach with 20
    const near = rankFarms({ tier: 16, res, budgetEx: 20, toEx: () => 21.2 });
    expect(near.every((p) => !p.blockers.includes("a bigger budget"))).toBe(
      true,
    );
    const all = { tier: 16, res, budgetEx: 1e5, toEx };
    // the castles open after the story
    const shut = rankFarms(all).filter((p) => p.blockers.length);
    expect(shut.map((p) => p.farm.id)).toEqual(["warlords"]);
    const picks = rankFarms({ ...all, done: ["ch-sevira"] });
    expect(picks.every((p) => !p.blockers.length)).toBe(true);
    expect(picks[0].farm.id).toBe("breach-cities");
  });
  it("still ranks when prices have not loaded", () => {
    const picks = rankFarms({
      tier: 3,
      res: mine,
      budgetEx: 5,
      toEx: () => null,
    });
    expect(picks[0].farm.id).toBe("essence");
  });
  it("gives every farm a dated source and says when the list is old", () => {
    for (const f of FARMS) expect(f.sources.length).toBeGreaterThan(0);
    for (const s of Object.values(SOURCES))
      expect(Date.parse(s.date)).toBeGreaterThan(Date.parse("2026-12-11"));
    expect(isStale(Date.parse("2027-01-05"))).toBe(false);
    expect(isStale(Date.parse("2027-02-01"))).toBe(true);
  });

  it("uses the game's own wording for every tablet line and search", () => {
    const stats = readFileSync("public/data/en/stats.ndjson", "utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((l) => {
        const row = JSON.parse(l);
        return row.stats ?? [row];
      });
    for (const line of LINES) {
      const hits = stats.filter((s) => s.ref === line.ref);
      expect(hits.length, line.ref).toBeGreaterThan(0);
      const texts: string[] = hits
        .flatMap((s) => s.matchers.map((m: { string: string }) => m.string))
        .filter(
          (t: string) => !/reduced|slower|Area(?! of Effect)|Your Maps/.test(t),
        );
      const re = new RegExp(line.re, "i");
      const found = texts.filter((t) => re.test(t.replaceAll("#", "2")));
      expect(found.length, `${line.re} in ${texts}`).toBeGreaterThan(0);
    }
  });
  it("keeps the tablet presets inside the game's limit", () => {
    const picks = TAB[1].items
      .slice(0, 11)
      .map((i) => ({ group: TAB[1].name, label: i.label }));
    expect(build(TAB, picks).over).toBe(false);
  });

  it("tells a tablet worth selling from filler", () => {
    const good = readTablet(
      parse(
        TABLET(
          "Ritual",
          "Adds Ritual Altars to a Map",
          `{ Suffix Modifier "of Prayers" }
Ritual Altars in Map allow rerolling Favours 3(1-3) additional times`,
          6,
        ),
      ),
    );
    expect(good.type).toBe("Ritual");
    expect(good.uses).toBe(6);
    expect(good.tone).toBe("good");
    expect(good.lines[0]).toMatchObject({ value: 3, top: true });
    const filler = readTablet(
      parse(
        TABLET(
          "Abyss",
          "Adds Abysses to a Map",
          `{ Prefix Modifier "Bountiful" }
30(25-35)% increased Gold found in Map`,
        ),
      ),
    );
    expect(filler.tone).toBe("low");
    expect(filler.why).toContain("Any three");
    const of = (type: string, line: string) =>
      readTablet(
        parse(TABLET(type, "x", `{ Suffix Modifier "of Tests" }\n${line}`)),
      );
    expect(
      of(
        "Expedition",
        "Expeditions have +40(30-40)% Surpassing chance to contain an additional Verisium Remnant",
      ).tone,
    ).toBe("good");
    // in no guide, so it isn't called worthless
    const odd = of(
      "Abyss",
      "Abysses in Map spawn 30(20-30)% increased Monsters",
    );
    expect(odd.tone).toBe("mid");
    expect(odd.why).toContain("No guide");
    expect(
      of(
        "Irradiated",
        "Map has 90(70-100)% increased chance to contain Shrines",
      ).tone,
    ).toBe("low");
  });
  it("judges a waystone by the resistances you have", () => {
    const item = parse(
      WAYSTONE(
        `{ Prefix Modifier "Frostbitten" (Tier: 1) }
Monsters deal 18(15-19)% of Damage as Extra Cold
{ Prefix Modifier "Profane" (Tier: 1) }
Monsters deal 17(15-19)% of Damage as Extra Chaos
{ Suffix Modifier "of Smothering" (Tier: 1) }
Players have 50(60-50)% less Recovery Rate of Life and Energy Shield`,
        2,
      ),
    );
    const bad = readWaystone(item, mine);
    expect(bad.tone).toBe("low");
    expect(bad.slots).toBe(2);
    expect(bad.dangers[0].text).toBe("17% extra chaos damage");
    expect(bad.dangers[0].why).toContain("20% harder at your -15%");
    expect(bad.dangers.map((d) => d.text)).toContain("50% less recovery");
    const fine = readWaystone(item, {
      cold: 75,
      chaos: 60,
      lightning: 75,
      fire: 75,
    });
    expect(fine.tone).not.toBe("low");
  });
  it("counts lower maximum resistances only when you are near the cap", () => {
    const item = parse(
      WAYSTONE(
        `{ Suffix Modifier "of Exposure" (Tier: 1) }
-9(-10--7)% maximum Player Resistances`,
        4,
      ),
    );
    expect(readWaystone(item, mine).tone).toBe("good");
    const near = readWaystone(item, { ...mine, fire: 75 });
    expect(near.dangers[0].text).toBe("-9% maximum resistances");
  });
  it("never says to leave a tablet or waystone", () => {
    const item = parse(
      TABLET(
        "Breach",
        "Adds an Otherworldy Breach to a Map",
        `{ Prefix Modifier "Elevated" }
15(12-18)% increased Experience gain in Map`,
      ),
    );
    const fit = evaluateFit(item, defaultGloam());
    expect(verdict(item, fit, null, null, 1).kind).toBe("CHECK");
    const cheap = priceFromListings(asks(0.2, 0.2, 0.3, 0.3, 0.4), 1);
    expect(verdict(item, fit, cheap, null, 1).why).toContain("Use it yourself");
  });

  it("counts maps by seed and starts over after a break", () => {
    const at = (min: number, zone: string, seed: number) =>
      ({
        type: "load-zone",
        ts: min * 6e4,
        ms: 0,
        zone,
        areaLevel: 79,
        seed,
      }) as const;
    let s = EMPTY;
    s = stepRun(s, at(1, "mapaugury", 5));
    s = stepRun(s, at(3, "hideoutfelled", 1));
    s = stepRun(s, at(4, "mapaugury", 5));
    expect(s.maps).toBe(1);
    s = stepRun(s, at(11, "mapcrypt", 6));
    s = stepRun(s, {
      type: "player-death",
      ts: 12 * 6e4,
      ms: 0,
      charName: "x",
    });
    s = stepRun(s, at(21, "mapcrypt", 7));
    expect(s).toMatchObject({ maps: 3, deaths: 1 });
    expect(pace(s)).toBeCloseTo(6);
    s = stepRun(s, at(200, "mapcrypt", 8));
    expect(s.maps).toBe(1);
  });
});

describe("quick price tag", () => {
  const cfg = defaultGloam();
  const plan = (text: string, avg = false, averagesIn = true) => {
    const item = parse(text);
    return planFor(item, evaluateFit(item, cfg), avg, false, averagesIn);
  };
  it("searches only for items that could be worth it", () => {
    expect(plan(RING)).toBe("search");
    const junk = readFileSync("specs/gloam/junk.txt", "utf8");
    expect(plan(junk)).toBe("none");
  });
  it("uses the average for things that are all alike", () => {
    const orb = `Item Class: Stackable Currency
Rarity: Currency
Orb of Annulment
--------
Stack Size: 3/20
--------
Removes a random modifier from an item
`;
    expect(plan(orb, true)).toBe("average");
    // nothing to go by yet is no reason to use up a search
    expect(plan(orb, false, false)).toBe("none");
    expect(plan(orb, false)).toBe("search");
    expect(parse(orb).stackSize?.value).toBe(3);
  });
  it("searches wanted tablets and high waystones", () => {
    const omen = TABLET(
      "Ritual",
      "Adds Ritual Altars to a Map",
      `{ Suffix Modifier "of Omens" }
Ritual Favours in Map have 63(35-70)% increased chance to be Omens`,
    );
    expect(plan(omen)).toBe("search");
    expect(
      plan(
        WAYSTONE(`{ Prefix Modifier "Tough" (Tier: 1) }
20(20-25)% more Monster Life`),
      ),
    ).toBe("search");
    expect(
      plan(
        WAYSTONE(
          `{ Prefix Modifier "Tough" (Tier: 1) }
20(20-25)% more Monster Life`,
          0,
          12,
        ),
      ),
    ).toBe("none");
  });
  it("stays on the screen", () => {
    const screen = { width: 1600, height: 900 };
    const size = { width: 200, height: 100 };
    expect(placeTag({ x: 100, y: 100 }, screen, size)).toEqual({
      x: 122,
      y: 122,
    });
    expect(placeTag({ x: 1590, y: 890 }, screen, size)).toEqual({
      x: 1368,
      y: 768,
    });
  });
});

describe("passive tree", () => {
  const data = openTree(
    JSON.parse(
      readFileSync("public/data/gloam/passive-tree.json", "utf8"),
    ) as RawTree,
  );
  const byName = (name: string, near = 0) =>
    [...data.nodes.values()]
      .filter((n) => n.name === name && !n.ascendancy)
      .sort((a, b) => Math.abs(a.id - near) - Math.abs(b.id - near))[0].id;
  const START = startOf(data, "Shadow")!;
  const ASC = 5162;
  /** shortest way from the start, through nodes any Shadow can take */
  const from = (goal: number, roots = [START]) => {
    const back = new Map<number, number>(roots.map((r) => [r, r]));
    const queue = [...roots];
    for (const at of queue) {
      if (at === goal) break;
      for (const to of data.next.get(at) ?? []) {
        const n = data.nodes.get(to)!;
        if (back.has(to) || n.kind === "s" || n.only || n.free) continue;
        back.set(to, at);
        queue.push(to);
      }
    }
    const path = [];
    for (let at = goal; back.get(at) !== at; at = back.get(at)!) path.push(at);
    return path.reverse();
  };
  const cold = byName("Embracing Frost");
  const chaos = byName("Distant Dreamer");
  const steps1 = byName("Silent Steps");
  const spec = (nodes: number[], sets = {}) => ({
    title: "t",
    version: "1_0",
    classId: 4,
    ascendancy: "Shadow1",
    nodes: [...new Set([START, ASC, ...nodes])],
    sets,
    attrs: {},
  });
  const needs = {
    weights: defaultGloam().weights,
    res: { cold: 2, chaos: -15, lightning: 75, fire: 75 },
  };
  it("finds points close by, each with a way that hangs together", () => {
    const mine = spec(from(steps1));
    const found = nearPoints(data, mine, 5);
    expect(found.length).toBeGreaterThan(5);
    for (const { goal, path } of found) {
      expect(path.length).toBeLessThanOrEqual(5);
      expect(path.at(-1)).toBe(goal);
      expect(path.some((id) => mine.nodes.includes(id))).toBe(false);
      const own = new Set(mine.nodes);
      for (const id of path) {
        expect(data.next.get(id)!.some((to) => own.has(to))).toBe(true);
        own.add(id);
      }
    }
  });
  it("puts the best for each point first and names a way once", () => {
    const best = bestNear([
      { goal: 3, path: [1, 2, 3], more: 0.09 },
      { goal: 2, path: [1, 2], more: 0.08 },
      { goal: 9, path: [8, 9], more: 0.02 },
      { goal: 7, path: [7], more: 0 },
    ]);
    expect(best.map((b) => b.goal)).toEqual([2, 9]);
  });

  const joined = (have: number[], path: Array<{ id: number }>) => {
    const own = new Set(have);
    return path.every(({ id }) => {
      const ok = (data.next.get(id) ?? []).some((x) => own.has(x));
      own.add(id);
      return ok;
    });
  };

  it("has the 1.0 tree", () => {
    expect(data.nodes.size).toBeGreaterThan(4500);
    expect(data.classes[4].a.Shadow1).toBe("Assassin");
    expect(data.nodes.get(ASC)!.ascendancy).toBe("Assassin");
    for (const e of data.edges) expect(e.a && e.b).toBeTruthy();
  });
  it("reads every tree of a code, with weapon sets and attributes", async () => {
    const xml = `<?xml version="1.0"?><PathOfBuilding2><Build level="80"/><Tree activeSpec="3">
      <Spec title="empty" nodes="${START},${ASC}"/>
      <Spec title="^xFFAA00Early" treeVersion="1_0" classInternalId="4" ascendancyInternalId="Shadow1" nodes="${START},${ASC},${cold}"/>
      <Spec treeVersion="1_0" classInternalId="4" ascendancyInternalId="Shadow1" nodes="${START},${ASC},${cold},${chaos},722">
        <WeaponSet1 nodes="${cold}"/><WeaponSet2 nodes="${chaos}"/>
        <Overrides><AttributeOverride strNodes="" dexNodes="722" intNodes=""/></Overrides></Spec></Tree></PathOfBuilding2>`;
    const { specs, active } = await readTrees(xml);
    expect(specs.map((s) => s.title)).toEqual(["Early", "Tree 2"]);
    expect(active).toBe(1);
    expect(laneOf(specs[1], cold)).toBe(1);
    expect(laneOf(specs[1], chaos)).toBe(2);
    expect(about(data.nodes.get(722)!, "Shadow", specs[1]).stats).toEqual([
      "+5 to Dexterity",
    ]);
    expect(countPoints(data, specs[1])).toMatchObject({
      main: 1,
      ascendancy: 0,
      sets: [0, 1, 1, 0],
      unknown: 0,
    });
    await expect(
      readTrees("<PathOfBuilding2><Build/></PathOfBuilding2>"),
    ).rejects.toThrow("no passive points");
  });
  it("counts only resistance that is still needed", () => {
    expect(resFrom("+5% to Cold and Lightning Resistances")).toEqual({
      cold: 5,
      lightning: 5,
    });
    expect(resFrom("+1% to maximum Cold Resistance")).toEqual({});
    expect(resFrom("Minions have +5% to Cold Resistance")).toEqual({});
    const w = worthOf(["+5% to all Elemental Resistances"], needs);
    expect(Object.keys(w.by)).toEqual(["coldRes"]);
    expect(worthOf(["10% increased Attack Speed with Bows"], needs).value).toBe(
      0,
    );
  });
  it("plans every point once, each step joined to the one before", () => {
    const target = spec([...from(cold), ...from(chaos), ...from(steps1)]);
    const plan = planTree(data, null, target, needs);
    const all = plan.steps.flatMap((s) => s.path);
    expect(joined([START], all)).toBe(true);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    expect(all).toHaveLength(countPoints(data, target).main);
    expect(plan.loose).toEqual([]);
    expect(inOrder(plan.steps).reduce((n, s) => n + s.cost, 0)).toBe(
      all.length,
    );
    // taking them one by one ends with nothing left
    let mine = emptyTree(target);
    for (const s of plan.steps) {
      for (const p of s.path) mine = mark(mine, [p.id], p.lane);
    }
    expect(planTree(data, mine, target, needs)).toMatchObject({
      steps: [],
      refund: [],
      keep: [],
      move: [],
    });
  });
  it("marks what a step hangs on when it is taken out of turn", () => {
    const target = spec([...from(cold), ...from(chaos), ...from(steps1)]);
    const { steps } = planTree(data, null, target, needs);
    for (const s of steps) {
      expect(joined([START], chain(data, emptyTree(target), steps, s))).toBe(
        true,
      );
    }
  });
  it("keeps weapon sets and the ascendancy apart", () => {
    const shared = from(cold).slice(0, -3);
    const own1 = from(cold).slice(-3);
    const asc = from(12799, [ASC]);
    const target = spec([...from(cold), ...asc], { 1: own1 });
    const plan = planTree(data, spec(shared), target, needs);
    expect(plan.steps.map((s) => s.lane).sort()).toEqual([1, "asc"].sort());
    const set = plan.steps.find((s) => s.lane === 1)!;
    expect(set.path.map((p) => [p.id, p.lane])).toEqual(
      own1.map((id) => [id, 1]),
    );
    // the same points taken for both sets are not missing, but sit elsewhere
    const both = planTree(data, spec(from(cold)), target, needs);
    expect(both.move).toHaveLength(3);
    expect(both.steps.every((s) => s.lane === "asc")).toBe(true);
  });
  it("gives points back without cutting the tree", () => {
    const target = spec(from(cold));
    const extra = from(chaos).filter((id) => !target.nodes.includes(id));
    const plan = planTree(
      data,
      spec([...from(cold), ...from(chaos)]),
      target,
      needs,
    );
    expect(plan.refund).toHaveLength(extra.length);
    // giving back in this order is taking them in the reverse order
    expect(
      joined(
        target.nodes,
        [...plan.refund].reverse().map((id) => ({ id })),
      ),
    ).toBe(true);
    // a later stage takes them, so they stay
    const early = planTree(
      data,
      spec([...from(cold), ...from(chaos)]),
      target,
      needs,
      new Set(from(chaos)),
    );
    expect([...early.refund, ...early.keep]).toEqual([]);
    // points the rest hangs on stay
    const holds = planTree(data, spec(from(cold)), spec([cold]), needs);
    expect(holds.refund).toEqual([]);
    expect(holds.keep).toHaveLength(from(cold).length - 1);
  });
  it("never builds on a point it wants back", () => {
    const target = spec(from(cold));
    const nearby = (data.next.get(cold) ?? []).filter(
      (id) => !target.nodes.includes(id),
    );
    const plan = planTree(data, spec(nearby), target, needs);
    expect(
      joined(
        [START],
        plan.steps.flatMap((s) => s.path),
      ),
    ).toBe(true);
  });
  it("says so when nothing leads to a point", () => {
    expect(planTree(data, null, spec([cold]), needs).loose).toEqual([cold]);
  });
  it("finds missing resistance nearby, not what is capped", () => {
    const near = nearRes(data, spec(from(chaos)), null, needs, {
      cold: 75,
      chaos: 30,
      lightning: 75,
      fire: 75,
    });
    expect(near.length).toBeGreaterThan(0);
    for (const r of near) {
      expect(Object.keys(r.gain).every((k) => /cold|chaos/.test(k))).toBe(true);
      expect(
        joined(
          [START, ...from(chaos)],
          r.path.map((id) => ({ id })),
        ),
      ).toBe(true);
    }
  });
  it("moves a point between sets instead of doubling it", () => {
    let mine = mark(spec([]), [cold], 1);
    mine = mark(mine, [cold], 2);
    expect(mine.nodes.filter((id) => id === cold)).toHaveLength(1);
    expect(mine.sets).toEqual({ 2: [cold] });
    expect(mark(mine, [cold], null).sets).toEqual({});
  });
});

describe("loot filter", () => {
  interface Drop {
    [key: string]: string | number | undefined;
  }
  interface Block {
    show: boolean;
    title: string;
    rules: Array<[string, string, string[]]>;
    goesOn: boolean;
    size: number;
    sound?: boolean;
  }
  const CHECKS =
    /^(Class|BaseType|Rarity|ItemLevel|AreaLevel|UnidentifiedItemTier|Base(Armour|Evasion|EnergyShield)|StackSize|Quality|Sockets|WaystoneTier|GemLevel|Corrupted|TwiceCorrupted|Mirrored|Identified|AnyEnchantment|HasExplicitMod|HasVaalUniqueMod|IsVaalUnique|AlwaysShow|Width|Height)$/;
  const LOOKS =
    /^(Set(FontSize|TextColor|BorderColor|BackgroundColor)|Play(Effect|AlertSound)|MinimapIcon|DisableDropSound)$/;
  /** reads a filter the way the game does; throws on a word the base filter never uses */
  function read(text: string): Block[] {
    const out: Block[] = [];
    for (const raw of text.split("\n")) {
      const line = raw.replace(/(^|\s)#.*$/, "").trim();
      if (!line) continue;
      const [word, ...rest] = line.split(/\s+/);
      if (word === "Show" || word === "Hide") {
        out.push({
          show: word === "Show",
          title: raw,
          rules: [],
          goesOn: false,
          size: 32,
        });
        continue;
      }
      const block = out[out.length - 1];
      if (word === "Continue") block.goesOn = true;
      else if (LOOKS.test(word)) {
        if (word === "SetFontSize") block.size = Number(rest[0]);
        if (word === "PlayAlertSound") block.sound = true;
      } else if (CHECKS.test(word)) {
        const m = /^(>=|<=|==|=|>|<)?\d*\s*(.*)$/.exec(
          rest.join(" ").replace(/^(>=|<=|==|=|>|<)(\d* ")/, "$1 $2"),
        )!;
        const said = /"/.test(m[2])
          ? [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1])
          : line
              .slice(word.length)
              .replace(/[<>=]+/g, "")
              .trim()
              .split(/\s+/);
        block.rules.push([word, m[1] ?? "", said]);
      } else throw new Error(`unknown word: ${raw}`);
    }
    return out;
  }
  function fits(rule: Block["rules"][number], drop: Drop) {
    const [word, op, want] = rule;
    const has = drop[word];
    if (word === "AlwaysShow") return false; // the game marks a few drops itself
    if (has === undefined) {
      return [
        "Corrupted",
        "Mirrored",
        "Identified",
        "TwiceCorrupted",
        "AnyEnchantment",
      ].includes(word)
        ? want[0] === "False"
        : /^\d+$/.test(want[0]) && word !== "UnidentifiedItemTier"
          ? op.includes("<") || (!op.includes(">") && want[0] === "0")
          : false;
    }
    if (typeof has === "string") {
      return want.some((w) => (op === "==" ? has === w : has.includes(w)));
    }
    const n = Number(want[0]);
    return op === ">="
      ? has >= n
      : op === "<="
        ? has <= n
        : op === ">"
          ? has > n
          : op === "<"
            ? has < n
            : has === n;
  }
  const drop = (blocks: Block[], item: Drop) =>
    blocks.find((b) => !b.goesOn && b.rules.every((r) => fits(r, item)));

  const base = (i: number) =>
    readFileSync(`public/data/gloam/filter/${BASES[i].file}.filter`, "utf8");
  const rates = { chaos: 12.5, divine: 300 };
  const tiers = tiersFor(rates, 10)!;
  const row = (name: string, ex: number, volume = 500) => ({
    name,
    value: ex / 300,
    volume,
    change: 0,
    points: [],
  });
  const drops = rankDrops(
    [
      row("Divine Orb", 300),
      row("Orb of Annulment", 105),
      row("Chaos Orb", 12.5),
      row("Exalted Orb", 1),
      row("Orb of Transmutation", 0.02),
      row("Some Brand New Orb", 900),
      row("Vaal Orb", 400, 0.1),
    ],
    300,
    tiers,
  );
  const needs = { level: 80, gear: true, short: ["cold", "chaos"] as const };
  it("doesn't let rounding make an Exalted Orb small", () => {
    const at = (name: string, ex: number) =>
      tiers[rankDrops([row(name, ex)], 300, tiers)[0].tier].name;
    const one = at("Chaos Orb", 1.5);
    expect(at("Exalted Orb", 0.9)).toBe(one);
    expect(at("Uncut Support Gem (Level 2)", 0.997)).toBe(one);
    expect(at("Regal Orb", 0.9)).not.toBe(one);
  });
  const made = (i: number, level = 80) =>
    makeFilter(
      base(i),
      drops,
      tiers,
      { ...needs, level, short: [...needs.short] },
      new Date(0),
    );

  it("sorts drops by what one is worth", () => {
    expect(tiers.map((t) => t.name)).toEqual([
      "5 divine or more",
      "1 divine or more",
      "100 exalted or more",
      "30 exalted or more",
      "10 exalted or more",
      "1 to 10 exalted, no sound",
      "Under 1 exalted, small or hidden",
    ]);
    expect(drops.map((d) => [d.name, d.tier])).toEqual([
      ["Some Brand New Orb", 1],
      ["Divine Orb", 1],
      ["Vaal Orb", 2], // hardly traded, so one step down
      ["Orb of Annulment", 2],
      ["Chaos Orb", 4],
      ["Exalted Orb", 5],
      ["Orb of Transmutation", 6],
    ]);
    // every step up has its own color and its own sound, and gets louder
    const loud = tiers.filter((t) => !t.quiet);
    const has = (re: RegExp) =>
      loud.map((t) => t.style.map((x) => re.exec(x)?.[1]).find(Boolean));
    expect(new Set(loud.map((t) => t.text + t.back)).size).toBe(loud.length);
    const sizes = has(/SetFontSize (\d+)/).map(Number);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(has(/PlayAlertSound (\d+)/)).size).toBe(loud.length);
    const volume = has(/PlayAlertSound \d+ (\d+)/).map(Number);
    expect(volume).toEqual([...volume].sort((a, b) => b - a));
    expect(tiersFor({ chaos: 12, divine: null }, 10)).toBe(null);
  });
  it("only writes words and names the base filter knows", () => {
    for (const i of BASES.keys()) {
      expect(isBase(base(i))).toBe(true);
      const text = made(i);
      expect(text.startsWith(MARK)).toBe(true);
      // NeverSink's part has new colors and is otherwise the same
      const bare = (t: string) =>
        t.replace(/^\s+Set(\w+Color|FontSize)\b.*\n/gm, "");
      const theirs = text.slice(text.indexOf("BASE FILTER ="));
      expect(bare(theirs.slice(theirs.indexOf("\n\n") + 2))).toBe(
        bare(base(i)),
      );
      expect(theirs).not.toContain(base(i));
      const own = text.slice(0, text.indexOf("= BASE FILTER"));
      expect(own).not.toContain("Some Brand New Orb");
      const known = knownBases(base(i));
      for (const b of read(own)) {
        for (const [word, , names] of b.rules) {
          if (word === "BaseType") {
            expect(names.every((n) => known.has(n))).toBe(true);
          }
        }
      }
      read(text);
    }
    expect(isBase("<html>404</html>")).toBe(false);
  });
  it("shows what sells and what fits, and hides junk", () => {
    const blocks = read(made(2));
    const coin = (BaseType: string) =>
      drop(blocks, {
        BaseType,
        Class: "Stackable Currency",
        AreaLevel: 80,
        StackSize: 1,
      })!;
    expect(coin("Divine Orb").title).toContain("1 divine");
    expect(coin("Orb of Annulment").title).toContain("100 exalted");
    // new things nobody listed yet are never hidden
    expect(coin("Some Brand New Orb").show).toBe(true);
    const gear = (item: Drop) =>
      drop(blocks, { Rarity: "Rare", ItemLevel: 80, AreaLevel: 80, ...item })!;
    expect(
      gear({
        Class: "Rings",
        BaseType: "Sapphire Ring",
        UnidentifiedItemTier: 1,
      }).title,
    ).toContain("resistance you lack");
    expect(
      gear({
        Class: "Boots",
        BaseType: "Daggerfoot Shoes",
        BaseEvasion: 90,
        BaseEnergyShield: 40,
        UnidentifiedItemTier: 4,
      }).title,
    ).toContain("evasion");
    expect(
      gear({
        Class: "Boots",
        BaseType: "Blacksteel Sabatons",
        BaseArmour: 200,
        UnidentifiedItemTier: 4,
      }).title,
    ).not.toContain("Your build");
    const junk = drop(blocks, {
      Class: "Two Hand Maces",
      BaseType: "Oak Greathammer",
      Rarity: "Normal",
      ItemLevel: 80,
      AreaLevel: 80,
    })!;
    expect(junk.show).toBe(false);
    // uniques are always there to look at
    for (const i of BASES.keys()) {
      const u = drop(read(made(i)), {
        Class: "Belts",
        BaseType: "Rawhide Belt",
        Rarity: "Unique",
        ItemLevel: 80,
        AreaLevel: 80,
      })!;
      expect(u.show).toBe(true);
    }
  });
  it("lights up what the open build is still missing", () => {
    const text = makeFilter(
      base(0),
      drops,
      tiers,
      {
        ...needs,
        short: [],
        wanted: {
          uniques: ["Ruby Ring"],
          bases: ["Topaz Ring", "No Such"],
          crafts: { bases: ["Ruby Ring", "Not This"], level: 75 },
          special: ["Crescent Dagger"],
          listed: ["Divine Orb", "Not This Either"],
        },
      },
      new Date(0),
    );
    const [first, dagger, second, third, fourth] = text.split("\n\n").slice(1);
    expect(dagger).toContain('BaseType == "Crescent Dagger"\n');
    expect(dagger).toContain("Rarity Normal Magic Rare");
    expect(first).toContain("your build: uniques");
    expect(first).toContain('BaseType == "Ruby Ring"');
    expect(first).toContain("Rarity Unique");
    expect(second).toContain('BaseType == "Topaz Ring"\n');
    expect(second).toContain("ItemLevel >= 80");
    // the game refuses a filter with a name it doesn't know
    expect(text).not.toMatch(/No Such|Not This/);
    expect(third).toContain('BaseType == "Ruby Ring"\n');
    expect(third).toContain("ItemLevel >= 75");
    expect(fourth).toContain("on your list");
    expect(fourth).toContain('BaseType == "Divine Orb"\n');
  });
  it("in strict mode hides what your class can't use and won't sell", () => {
    const strict = (i: number, level = 80) =>
      read(
        makeFilter(
          base(i),
          drops,
          tiers,
          {
            level,
            gear: true,
            short: ["cold"],
            own: true,
            weapons: weaponsOf(["Dagger", "Helmet", undefined]),
          },
          new Date(0),
        ),
      );
    for (const i of BASES.keys()) {
      const loose = read(base(i));
      const blocks = strict(i);
      const rare = (more: Drop, on = blocks) =>
        drop(on, {
          Rarity: "Rare",
          ItemLevel: 80,
          AreaLevel: 80,
          UnidentifiedItemTier: 1,
          ...more,
        })!;
      const bow = { Class: "Bows", BaseType: "Gemini Bow" };
      const plate = {
        Class: "Boots",
        BaseType: "Blacksteel Sabatons",
        BaseArmour: 200,
      };
      expect(rare(bow).show).toBe(false);
      expect(rare(plate).show).toBe(false);
      // the base filter plays a sound for these, so they could sell
      for (const x of [
        { ...bow, UnidentifiedItemTier: 5 },
        { ...plate, UnidentifiedItemTier: 5 },
        { ...bow, Sockets: 3 },
        { ...plate, Quality: 28 },
        { Class: "Belts", BaseType: "Heavy Belt", Rarity: "Normal" },
      ]) {
        expect(rare(x).title).toBe(rare(x, loose).title);
      }
      // what you can wear, jewellery and uniques are as before
      for (const x of [
        { Class: "Daggers", BaseType: "Glass Shank" },
        {
          Class: "Boots",
          BaseType: "Daggerfoot Shoes",
          BaseEvasion: 90,
          BaseEnergyShield: 40,
        },
        { Class: "Amulets", BaseType: "Gold Amulet" },
        { Class: "Bows", BaseType: "Gemini Bow", Rarity: "Unique" },
        { Class: "Jewels", BaseType: "Emerald" },
      ]) {
        expect(rare(x).title).toBe(rare(x, loose).title);
      }
      // a class nobody has seen yet still shows
      expect(rare({ Class: "New Things", BaseType: "Thing" }).show).toBe(true);
    }
    // on the way to maps too
    expect(
      drop(strict(1, 40), {
        Class: "Two Hand Maces",
        BaseType: "Oak Greathammer",
        Rarity: "Rare",
        ItemLevel: 40,
        AreaLevel: 40,
      })!.show,
    ).toBe(false);
  });
  it("fits another class: a Witch keeps wands and hides daggers and armour", () => {
    const weapons = weaponsOf([], "Witch");
    expect(weapons).toEqual(["Wands", "Foci", "Sceptres", "Staves"]);
    expect(weaponsOf(["Bow"], "Witch")).toEqual(["Bows"]);
    for (const i of BASES.keys()) {
      const blocks = read(
        makeFilter(
          base(i),
          drops,
          tiers,
          {
            level: 80,
            gear: true,
            short: [],
            own: true,
            weapons,
            not: ["armour", "evasion"],
          },
          new Date(0),
        ),
      );
      const rare = (more: Drop) =>
        drop(blocks, {
          Rarity: "Rare",
          ItemLevel: 80,
          AreaLevel: 80,
          UnidentifiedItemTier: 1,
          ...more,
        })!;
      const boots = { Class: "Boots", BaseType: "Daggerfoot Shoes" };
      expect(rare({ Class: "Daggers", BaseType: "Glass Shank" }).show).toBe(
        false,
      );
      expect(rare({ ...boots, BaseEvasion: 90 }).show).toBe(false);
      const good = { UnidentifiedItemTier: 5 };
      expect(rare({ ...boots, BaseEnergyShield: 40, ...good }).title).toContain(
        "Your build: energy shield",
      );
      expect(
        rare({ Class: "Wands", BaseType: "Bone Wand", ...good }).title,
      ).toContain("Your build: wands");
    }
  });
  it("is written again after 5 levels, or when the maps begin", () => {
    expect(filterDue(20, 24)).toBe(false);
    expect(filterDue(20, 25)).toBe(true);
    expect(filterDue(63, 65)).toBe(true);
    expect(filterDue(66, 90)).toBe(false);
  });
  it("shows gear near your level while leveling", () => {
    const blocks = read(made(1, 40));
    const dagger = (ItemLevel: number) =>
      drop(blocks, {
        Class: "Daggers",
        BaseType: "Glass Shank",
        Rarity: "Rare",
        ItemLevel,
        AreaLevel: ItemLevel,
      })!.title;
    expect(dagger(38)).toContain("daggers");
    expect(dagger(20)).not.toContain("Your build");
  });
  describe("lean: only what can reach 10 exalted", () => {
    const rows = [
      row("Divine Orb", 300),
      row("Chaos Orb", 12.5),
      row("Exalted Orb", 1),
      row("Vaal Orb", 0.05),
      row("Orb of Transmutation", 0.02),
      row("Iron Rune", 0.03),
      row("Greater Iron Rune", 2),
      row("Uncut Skill Gem (Level 19)", 45),
      row("Uncut Skill Gem (Level 18)", 0.3),
    ];
    const lean = (level = 80, tier = 14) => {
      const text = makeFilter(
        base(3),
        rankDrops(rows, 300, tiers),
        tiers,
        {
          level,
          gear: true,
          own: true,
          short: ["cold", "chaos"],
          weapons: ["Daggers"],
          lean: {
            minEx: 10,
            tier,
            trash: trashIn(rows, 300),
            gems: gemsIn(rows, 300),
            whites: [
              { base: "Heavy Belt", ex: 12 },
              { base: "Utility Belt", ex: 4 },
            ],
            uniques: uniqueBases(
              [
                { name: "Headhunter", base: "Heavy Belt" },
                { name: "Meginord's Girdle", base: "Heavy Belt" },
                { name: "Sure", base: "Glass Shank" },
                { name: "Cheap", base: "Rawhide Belt" },
                { name: "Nobody lists it", base: "Conqueror Plate" },
              ],
              [
                { name: "Headhunter", ex: 9000 },
                { name: "Meginord's Girdle", ex: 2 },
                { name: "Sure", ex: 320 },
                { name: "Cheap", ex: 1 },
              ],
            ),
          },
        },
        new Date(0),
      );
      const own = text.slice(0, text.indexOf("= BASE FILTER"));
      const known = knownBases(base(3));
      for (const b of read(own)) {
        for (const [word, op, names] of b.rules) {
          if (word === "BaseType" && op === "==") {
            expect(names.filter((n) => !known.has(n))).toEqual([]);
          }
        }
      }
      return read(text);
    };
    const blocks = lean();
    const at = (item: Drop, on = blocks) =>
      drop(on, { AreaLevel: 80, ItemLevel: 80, ...item })!;
    const coin = (BaseType: string, StackSize = 1) =>
      at({ BaseType, StackSize, Class: "Stackable Currency" });

    it("keeps useful stackables quiet and drops the trash", () => {
      expect(coin("Divine Orb").title).toContain("1 divine");
      expect(coin("Chaos Orb").title).toContain("Price: 10 exalted");
      expect(coin("Exalted Orb").title).toContain("Useful");
      expect(coin("Exalted Orb", 12).title).toContain("a stack of 10");
      expect(coin("Vaal Orb").title).toContain("Useful");
      expect(coin("Orb of Transmutation").show).toBe(false);
      expect(coin("Orb of Transmutation", 5).show).toBe(true);
      for (const n of ["Scroll of Wisdom", "Regal Shard"]) {
        expect(coin(n, 20).show).toBe(false);
      }
      const rune = (BaseType: string) =>
        at({ BaseType, Class: "Augment", StackSize: 1 });
      expect(rune("Iron Rune").show).toBe(false);
      expect(rune("Greater Iron Rune").title).toContain("Useful");
      // new things nobody has a price for are never hidden
      expect(coin("Some Brand New Orb").show).toBe(true);
    });
    it("shows gems, tablets and waystones by use", () => {
      const gem = (GemLevel: number) =>
        at({ BaseType: "Uncut Skill Gem", Class: "Skill Gems", GemLevel });
      expect(gem(19).title).toContain("Price");
      expect(gem(18).show).toBe(false);
      expect(
        at({ BaseType: "Breach Tablet", Class: "Tablet", Rarity: "Magic" })
          .title,
      ).toContain("Tablets");
      const map = (WaystoneTier: number, on = blocks) =>
        at(
          {
            Class: "Waystones",
            BaseType: "Waystone",
            Rarity: "Rare",
            WaystoneTier,
          },
          on,
        ).show;
      expect(map(15)).toBe(true);
      expect(map(13)).toBe(true);
      expect(map(12)).toBe(false);
    });
    it("goes by the dearest unique on a base, one step down if it can be another", () => {
      const unique = (BaseType: string) =>
        at({ Rarity: "Unique", BaseType, Class: "Belts" });
      expect(unique("Glass Shank").title).toContain("1 divine");
      expect(unique("Heavy Belt").title).toContain("Unique: 1 divine");
      // cheap ones stay for Orbs of Chance, without a sound
      expect(unique("Rawhide Belt").show).toBe(true);
      expect(unique("Rawhide Belt").title).toContain("cheap");
      const named = read(base(3)).flatMap((b) =>
        b.rules.some(([w, , v]) => w === "Rarity" && v.join() === "Unique")
          ? b.rules.flatMap(([w, , v]) => (w === "BaseType" ? v : []))
          : [],
      );
      expect(named.length).toBeGreaterThan(300);
      for (const n of named) {
        if (!unique(n).show) throw new Error(`${n} is hidden`);
      }
      // no price at all: NeverSink's word counts
      expect(unique("Conqueror Plate").title).toContain("$tier->t2");
    });
    it("shows only gear with the best chance", () => {
      const rare = (UnidentifiedItemTier: number, more: Drop) =>
        at({
          Rarity: "Rare",
          Identified: "False",
          UnidentifiedItemTier,
          ...more,
        });
      const shoes = {
        Class: "Boots",
        BaseType: "Daggerfoot Shoes",
        BaseEvasion: 90,
        BaseEnergyShield: 40,
      };
      const ring = { Class: "Rings", BaseType: "Sapphire Ring" };
      const mace = { Class: "Two Hand Maces", BaseType: "Oak Greathammer" };
      expect(rare(5, shoes).title).toContain("Yours");
      expect(rare(3, shoes).show).toBe(false);
      expect(rare(4, ring).title).toContain("resistance you lack");
      expect(rare(3, ring).show).toBe(false);
      expect(rare(5, mace).show).toBe(false);
      expect(
        at({ Class: "Belts", BaseType: "Heavy Belt", Rarity: "Normal" }).title,
      ).toContain("last check");
      expect(
        at({ Class: "Belts", BaseType: "Utility Belt", Rarity: "Normal" }).show,
      ).toBe(true);
      expect(
        at({ Class: "Boots", BaseType: "Daggerfoot Shoes", Rarity: "Normal" })
          .show,
      ).toBe(false);
      // a class nobody has seen yet still shows
      expect(rare(1, { Class: "New Things", BaseType: "Thing" }).show).toBe(
        true,
      );
    });
    it("always lights up white Heavy and Utility Belts, whatever is chosen", () => {
      for (const i of [0, 1, 2, 3])
        for (const minEx of [0, 10, 40])
          for (const level of [10, 80])
            for (const ex of [null, 0.5, 25, 400]) {
              const steps = tiersFor(rates, minEx || 1)!;
              const filter = read(
                makeFilter(
                  base(i),
                  rankDrops(rows, 300, steps),
                  steps,
                  {
                    level,
                    gear: true,
                    own: true,
                    short: ["cold"],
                    lean: minEx
                      ? {
                          minEx,
                          tier: 15,
                          trash: trashIn(rows, 300),
                          gems: [],
                          uniques: [],
                          whites: ["Heavy Belt", "Utility Belt"].map((b) => ({
                            base: b,
                            ex,
                          })),
                        }
                      : null,
                  },
                  new Date(0),
                ),
              );
              for (const BaseType of ["Heavy Belt", "Utility Belt"])
                for (const AreaLevel of [1, 30, 64, 65, 82]) {
                  const b = at(
                    {
                      Class: "Belts",
                      BaseType,
                      Rarity: "Normal",
                      Identified: "True",
                      AreaLevel,
                      ItemLevel: AreaLevel,
                    },
                    filter,
                  );
                  expect([b.show, b.sound, b.title]).toEqual([
                    true,
                    true,
                    b.title,
                  ]);
                  if (minEx === 10 && ex == null) {
                    expect(b.title).toContain("Orbs of Chance");
                  }
                }
            }
    });
    it("leaves the campaign's gear alone", () => {
      const blocks = lean(40, 0);
      expect(
        at(
          {
            Class: "Daggers",
            BaseType: "Glass Shank",
            Rarity: "Rare",
            ItemLevel: 38,
            AreaLevel: 38,
          },
          blocks,
        ).title,
      ).toContain("Your build: daggers");
      const early = (BaseType: string, more: Drop = {}) =>
        at({ BaseType, StackSize: 1, AreaLevel: 38, ...more }, blocks).show;
      expect(early("Orb of Transmutation")).toBe(true);
      expect(early("Regal Shard")).toBe(true);
      expect(early("Rawhide Belt", { Rarity: "Unique", Class: "Belts" })).toBe(
        true,
      );
      expect(early("Scroll of Wisdom")).toBe(false);
      expect(
        at(
          {
            Class: "Rings",
            BaseType: "Iron Ring",
            Rarity: "Rare",
            ItemLevel: 38,
            AreaLevel: 38,
          },
          blocks,
        ).show,
      ).toBe(true);
    });
  });
  it("leaves gear alone when switched off, and notices moved prices", () => {
    const text = makeFilter(
      base(2),
      drops,
      tiers,
      { level: 80, gear: false, short: [] },
      new Date(0),
    );
    expect(text).not.toContain("Your build");
    const saved = Object.fromEntries(drops.map((d) => [d.name, d.tier]));
    const now = stepsOf(drops, tiers);
    expect(movedSince(saved, now, tiers)).toEqual([]);
    expect(
      movedSince(
        { ...saved, "Chaos Orb": 1, "Old Orb": 3, "Exalted Orb": 6 },
        now,
        tiers,
      ).sort(),
    ).toEqual(["Chaos Orb", "Old Orb"]);
  });
});
