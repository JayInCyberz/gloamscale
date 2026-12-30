import { describe, expect, it } from "vitest";
import { amountOf, collect, convert, prepare, search } from "@/web/gloam/find";
import { INDEX } from "@/web/gloam/home";
import { labelOf } from "@/web/gloam/nav";
import { CRAFT_ITEMS, TERMS, whatDoes } from "@/web/gloam/glossary";

const price = (name: string, ex: number, volume = 1, unique = false) => ({
  name,
  ex,
  volume,
  unique,
  change: 5,
});
const PRICES = [
  price("Divine Orb", 300, 900),
  price("Exalted Orb", 1, 1000),
  price("Chaos Orb", 12.5, 800),
  price("Greater Chaos Orb", 30, 50),
  price("Orb of Annulment", 105, 200),
  price("Greater Jeweller's Orb", 6, 80),
  price("Omen of Whittling", 120, 90),
  price("Mirror of Kalandra", 200000, 10),
  price("Atziri's Disdain", 120, 0, true),
];
const ready = prepare(
  collect({
    cfg: {
      campaignDone: ["beira"],
      res: { cold: 2, chaos: -15, lightning: 40, fire: 50 },
    },
    prices: PRICES,
    farms: [],
    mine: [
      {
        id: "1",
        name: "Gloom Loop, Sapphire Ring",
        value: "13 exalted",
        line: "On sale.",
        to: { tab: "market", view: "selling" },
      },
    ],
    fmtEx: (ex) => `${ex} ex`,
  }),
);
const first = (q: string) => search(ready, q)[0]?.id;

describe("search everything", () => {
  it.each([
    ["div", "price:Divine Orb"],
    ["chaos", "price:Chaos Orb"],
    ["ex", "price:Exalted Orb"],
    ["annul", "price:Orb of Annulment"],
    ["whittling", "price:Omen of Whittling"],
    ["whitling", "price:Omen of Whittling"],
    ["gr jew", "price:Greater Jeweller's Orb"],
    ["jewellers", "price:Greater Jeweller's Orb"],
    ["atziris", "price:Atziri's Disdain"],
    ["mirror", "price:Mirror of Kalandra"],
    ["arbiter of ash", "boss:ash"],
    ["desecrate", "word:Desecrate"],
    ["desecration", "word:Desecrate"],
    ["ilvl", "word:Item level"],
    ["loot filter", "page:Loot filter"],
    ["stash", "page:Stash value"],
    ["flips", "page:Flips"],
    ["breach tablet", "tablet:Breach"],
    ["gloom", "mine:1"],
    ["beira", "campaign:beira"],
  ])("%s", (q, id) => expect(first(q)).toBe(id));

  it("finds the campaign's cold resistance", () => {
    const ids = search(ready, "cold resistance").map((h) => h.id);
    expect(ids).toContain("campaign:beira");
  });
  it("shows nothing for nonsense or nothing", () => {
    expect(search(ready, "zzzzqq")).toEqual([]);
    expect(search(ready, "   ")).toEqual([]);
    expect(search(ready, "(*[")).toEqual([]);
  });
  it("gives the answer without opening a page", () => {
    const [omen] = search(ready, "whittling");
    expect(omen.value).toBe("120 ex");
    expect(omen.lines.join(" ")).toContain("lowest level");
    // unknown price, still what it does
    expect(search(ready, "sinistral erasure")[0]).toMatchObject({
      kind: "Craft",
      value: "",
    });
  });
  it("has no two hits with one id", () => {
    const ids = ready.map((r) => r.hit.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("sums", () => {
  const exOf = (n: string) => PRICES.find((p) => p.name === n)?.ex ?? null;
  const sum = (q: string) => {
    const a = amountOf(q);
    return a && convert(a, ready, exOf, (n) => String(Number(n.toFixed(2))));
  };
  it("changes one currency into the others", () => {
    expect(sum("600 ex")).toMatchObject({ value: "2 div" });
    expect(sum("2 div in chaos")).toMatchObject({ value: "48 chaos" });
    expect(sum("0.5 divine")!.lines[0]).toBe(
      "The same as 12 chaos, or 150 ex.",
    );
    expect(sum("3x annul")).toMatchObject({ value: "1.05 div" });
    expect(sum("10 ex")).toMatchObject({ value: "0.8 chaos" });
  });
  it("leaves other searches alone", () => {
    expect(amountOf("arbiter")).toBeNull();
    expect(amountOf("0 ex")).toBeNull();
    expect(sum("15 blahblah")).toBeNull();
  });
});

describe("glossary", () => {
  it("says something about every item and term", () => {
    for (const name of CRAFT_ITEMS) expect(whatDoes(name), name).not.toBe("");
    for (const t of TERMS) expect(t.says.length, t.name).toBeGreaterThan(30);
    expect(whatDoes("Omen of the Blessed")).toBe("");
    expect(whatDoes("Greater Chaos Orb")).toMatch(/random/);
  });
});

it("still finds every page by the name its button had", () => {
  const old: Array<[string, string]> = [
    ["what to fix", "fix"],
    ["gear what-if", "whatif"],
    ["gems and jewels", "gems"],
    ["how to play", "play"],
    ["deaths", "deaths"],
    ["upgrade goals", "goal"],
    ["craft a piece", "craft"],
    ["crafting log", "log"],
    ["build checklist", "build"],
    ["selling", "selling"],
    ["stash", "stash"],
    ["buyers", "buyers"],
    ["bargains", "bargains"],
    ["flips", "flips"],
    ["prices", "prices"],
    ["trends", "movers"],
    ["alerts", "alerts"],
    ["checked", "selling"],
    ["where to farm", "where"],
    ["atlas tree", "atlas"],
    ["tablets", "tablets"],
    ["bosses", "bosses"],
    ["ritual", "ritual"],
    ["profit per hour", "pace"],
  ];
  const lost = old.filter(([name, view]) => {
    const pages = search(ready, name).filter((h) => h.kind === "Page");
    return !pages.some((h) => h.to && "view" in h.to && h.to.view === view);
  });
  expect(lost).toEqual([]);
});
it("has a button for every page the app can open", () => {
  for (const g of INDEX)
    for (const l of g.links)
      if ("view" in l.to) expect(labelOf(l.to)).not.toBe("");
});
