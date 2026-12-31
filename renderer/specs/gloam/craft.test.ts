import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, evaluateFit, wornFrom } from "@/web/gloam/build";
import { setTiers } from "@/web/gloam/tiers";
import { adviseCraft, poolFor, roughly, setCraftData } from "@/web/gloam/craft";

const json = (f: string) =>
  JSON.parse(readFileSync(`public/data/gloam/${f}.json`, "utf8"));
const parse = (text: string) => {
  const r = parseClipboard(text);
  if (r.isErr()) throw new Error(JSON.stringify(r.error));
  return r.value;
};

const ring = (
  mods: string[],
  { rarity = "Rare", ilvl = 78, tail = "" } = {},
) => `Item Class: Rings
Rarity: ${rarity}
${rarity === "Rare" ? "Gloom Loop\nSapphire Ring" : "Sapphire Ring"}
--------
Requires: Level 40
--------
Item Level: ${ilvl}
--------
{ Implicit Modifier — Elemental, Cold, Resistance }
+25(20-30)% to Cold Resistance (implicit)
${mods.length ? "--------\n" + mods.join("\n") : ""}${tail}`;
const LIFE = `{ Prefix Modifier "Robust" (Tier: 3) — Life }
+90(80-99) to maximum Life`;
const LIGHT = `{ Prefix Modifier "Humming" (Tier: 6) — Damage, Elemental, Lightning, Attack }
Adds 1(1-3) to 40(37-48) Lightning damage to Attacks`;
const ACC = `{ Prefix Modifier "Precise" (Tier: 6) — Attack }
+100(98-120) to Accuracy Rating`;
const CHAOS = `{ Suffix Modifier "of Exile" (Tier: 2) — Chaos, Resistance }
+20(20-23)% to Chaos Resistance`;
const COLD = `{ Suffix Modifier "of the Walrus" (Tier: 4) — Elemental, Cold, Resistance }
+30(26-30)% to Cold Resistance`;
const INT = `{ Suffix Modifier "of the Student" (Tier: 7) — Attribute }
+10(9-12) to Intelligence`;

const PRICES: Record<string, number> = {
  "Orb of Transmutation": 0.02,
  "Orb of Augmentation": 0.05,
  "Regal Orb": 0.6,
  "Greater Regal Orb": 3,
  "Perfect Regal Orb": 25,
  "Greater Exalted Orb": 4,
  "Perfect Exalted Orb": 40,
  "Chaos Orb": 12,
  "Greater Chaos Orb": 30,
  "Perfect Chaos Orb": 90,
  "Lesser Essence of Ruin": 0.5,
  "Essence of Ruin": 1,
  "Greater Essence of Ruin": 6,
  "Greater Essence of Thawing": 5,
};
const ask = (
  text: string,
  {
    worn = [ring([LIFE, CHAOS])],
    worth = null as number | null,
    budget = 20,
    prices = PRICES,
  } = {},
) => {
  const cfg = { ...defaultGloam(), budgetEx: budget };
  cfg.worn = worn.map((w, i) =>
    wornFrom(parse(w), ["Left ring", "Right ring"][i]),
  );
  const item = parse(text);
  const fit = evaluateFit(item, cfg);
  return adviseCraft(item, fit, cfg, (n) => prices[n] ?? null, worth);
};
const two = [ring([LIFE, CHAOS]), ring([LIFE, CHAOS])];

beforeAll(() => {
  setTiers(json("tiers"));
  setCraftData(json("craft"));
});
beforeEach(async () => {
  setupTests();
  await init("en");
});

describe("crafting helper", () => {
  it("says to try when open suffixes can take what is missing", () => {
    const a = ask(ring([LIFE, CHAOS]), { worn: two })!;
    expect(a.kind).toBe("try");
    expect(a.plan!.steps[0].use).toMatch(/Exalted Orb$/);
    expect(a.plan!.most).toBeLessThanOrEqual(20);
    expect(a.wanted.map((w) => w.label)).toContain("Cold res");
    // chaos resistance is on it already and can't come twice
    expect(a.wanted.map((w) => w.label)).not.toContain("Chaos res");
    expect(a.stop.join()).toContain("fit reaches");
  });
  it("only hopes for tiers the item level allows", () => {
    const top = (ilvl: number) =>
      ask(ring([LIFE, CHAOS], { ilvl }), { worn: two })!.wanted.find(
        (w) => w.label === "Cold res",
      )!.best;
    expect(top(82)).toContain("41-45");
    expect(top(78)).toContain("36-40");
  });
  it("never goes over the budget", () => {
    for (const budget of [1, 3, 8, 50]) {
      const a = ask(ring([LIFE]), { worn: two, budget })!;
      if (a.plan) expect(a.plan.most).toBeLessThanOrEqual(budget);
    }
  });
  it("starts a white or magic item with the cheap orbs, then a regal or essence", () => {
    const white = ask(ring([], { rarity: "Normal" }), { worn: two })!;
    expect(white.kind).toBe("try");
    expect(white.plan!.steps[0].use).toBe("Orb of Transmutation");
    const blue = ask(ring([CHAOS], { rarity: "Magic" }), { worn: two })!;
    expect(blue.plan!.steps[0].use).toBe("Orb of Augmentation");
    expect(blue.plan!.steps[1].use).toMatch(/Regal|Essence/);
    // one chaos resistance is the most it can hold
    expect(blue.plan!.steps.some((s) => /Ruin/.test(s.use))).toBe(false);
  });
  it("leaves out any plan with an unknown price", () => {
    const a = ask(ring([CHAOS], { rarity: "Magic" }), {
      worn: two,
      prices: {},
    })!;
    expect(a.kind).toBe("no");
    expect(a.why).toContain("prices");
  });
  it("stops on a full item, and on one that is worth more than it could become", () => {
    const full = ring([LIFE, LIGHT, ACC, CHAOS, COLD, INT]);
    expect(ask(full)!.kind).toBe("stop");
    expect(ask(ring([LIFE]), { worn: [full, full], worth: 60 })!.title).toBe(
      "Sell it instead",
    );
  });
  it("says a full upgrade is good once you can wear it", () => {
    const full = ring([LIFE, LIGHT, ACC, CHAOS, COLD, INT]);
    const cfg = { ...defaultGloam(), budgetEx: 20 };
    cfg.worn = [wornFrom(parse(ring([LIFE, CHAOS])), "Left ring")];
    const item = parse(full);
    const fit = evaluateFit(item, cfg);
    const can = adviseCraft(item, fit, cfg, (n) => PRICES[n] ?? null, null)!;
    expect(can.why).toMatch(/^It is good enough to wear and it is full/);
    const lacks = [{ name: "Intelligence", more: 53 }];
    const cant = adviseCraft(
      item,
      { ...fit, lacks },
      cfg,
      (n) => PRICES[n] ?? null,
      null,
    )!;
    expect(cant.title).toBe("Stop, use it as it is");
    expect(cant.why).toMatch(
      /^It is good enough to wear once you have 53 more Intelligence and it is full/,
    );
  });
  it("tells flat, % and hybrid evasion apart in what to hope for", () => {
    const vest = parse(`Item Class: Body Armours
Rarity: Rare
Gloom Coat
Corsair Vest
--------
Evasion Rating: 400
--------
Item Level: 80
--------
${LIFE}
${CHAOS}`);
    const cfg = { ...defaultGloam(), budgetEx: 20 };
    cfg.weights = { ...cfg.weights, evasion: 10 };
    const a = adviseCraft(
      vest,
      evaluateFit(vest, cfg),
      cfg,
      (n) => PRICES[n] ?? 1,
      null,
    )!;
    const labels = a.wanted.map((w) => w.label);
    expect(labels).toContain("% evasion");
    expect(new Set(labels).size).toBe(labels.length);
  });
  it("says nothing useful fits when only weak spots are open", () => {
    const a = ask(ring([CHAOS, COLD, INT, LIFE]), {
      worn: [
        ring([LIFE, LIGHT, CHAOS, COLD]),
        ring([LIFE, LIGHT, CHAOS, COLD]),
      ],
      budget: 2,
    })!;
    expect(a.wanted.every((w) => w.side === "p")).toBe(true);
  });
  it("won't touch corrupted items, and skips what you don't craft on", () => {
    expect(ask(ring([LIFE], { tail: "\n--------\nCorrupted" }))!.why).toContain(
      "corrupted",
    );
    expect(
      ask(`Item Class: Rings
Rarity: Rare
Gloom Loop
Sapphire Ring
--------
Item Level: 78
--------
Unidentified`),
    ).toBeNull();
  });
  it("gives the same answer every time", () => {
    const t = ring([LIFE, CHAOS]);
    expect(ask(t, { worn: two })).toEqual(ask(t, { worn: two }));
  });
});

describe("what an orb can add", () => {
  const m = (group: string, level: number) => ({
    side: "p" as const,
    group,
    level,
    name: "",
    lines: [],
  });
  const all = [m("a", 1), m("a", 40), m("a", 80), m("b", 10), m("b", 30)];
  const got = (ilvl: number, floor: number) =>
    poolFor(all, ilvl, floor).map((x) => `${x.group}${x.level}`);
  it("keeps the floor, but lets a mod that peaks under it through at its best", () => {
    expect(got(82, 0)).toHaveLength(5);
    expect(got(82, 35)).toEqual(["a40", "a80", "b30"]);
    expect(got(82, 50)).toEqual(["a80", "b30"]);
    expect(got(60, 50)).toEqual(["b30"]);
    expect(got(20, 50)).toEqual([]);
  });
  it("rounds chances the way people say them", () => {
    expect(roughly(0.24)).toBe("about 1 in 4");
    expect(roughly(0.5)).toBe("about 1 in 2");
    expect(roughly(0.71)).toBe("about 7 in 10");
    expect(roughly(0.99)).toBe("nearly 10 in 10");
    expect(roughly(0.0004)).toBe("under 1 in 1,000");
    expect(roughly(0)).toBe("under 1 in 1,000");
    expect(roughly(0.0012)).toBe("about 1 in 833");
  });
});
