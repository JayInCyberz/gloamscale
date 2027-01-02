import { describe, expect, it } from "vitest";
import { defaultGloam as freshGloam, GloamConfig } from "@/web/gloam/config";
import { homeRows, HomeInput } from "@/web/gloam/home";
import { rankFarms } from "@/web/gloam/farms";

/** a character with a cold and a chaos gap, setup behind it */
const defaultGloam = (): ReturnType<typeof freshGloam> => ({
  ...freshGloam(),
  setup: "done",
  res: { cold: 2, chaos: -15, lightning: null, fire: null },
});

const now = Date.parse("2026-12-29T12:00:00Z");
function rows(cfg: Partial<GloamConfig> = {}, more: Partial<HomeInput> = {}) {
  const full = { ...defaultGloam(), ...cfg };
  const tier = more.tier ?? 0;
  return homeRows({
    cfg: full,
    now,
    sales: [],
    upgrades: [],
    passive: null,
    build: [],
    tier,
    atlas: null,
    farms: rankFarms({
      tier,
      res: full.res,
      budgetEx: 20,
      toEx: (n) => n,
    }),
    xp: "Run tier 8.",
    fmtEx: (ex) => `${ex} ex`,
    ...more,
  });
}
const sale = (name: string, act: boolean) => ({
  key: name,
  name,
  amount: 5,
  currency: "chaos",
  ex: 60,
  at: now,
  pricedAt: now,
  nudge: { text: "Check the price again", act },
});
const character = {
  importedAt: now,
  level: 80,
  className: "",
  ascendancy: "",
  stats: {},
  skills: [],
  unread: [],
};

const guide = {
  name: "x",
  importedAt: 0,
  className: "",
  ascendancy: "",
  skillSets: [],
  skillPick: 0,
  gearSets: [],
  gearPick: 0,
  done: [],
};

describe("home", () => {
  it("names a hotfix about something of yours", () => {
    const notes = {
      title: "1.0.1 Hotfix 11",
      yours: new Set(["Eclipse does.", "And that."]),
    };
    expect(rows({}, { notes }).find((r) => r.id === "notes")).toMatchObject({
      title: "1.0.1 Hotfix 11 names something you use",
      why: "Eclipse does. 1 more line.",
    });
  });
  it("starts a new user with the import, a build and the campaign", () => {
    expect(rows().map((r) => r.id)).toEqual([
      "import",
      "tree",
      "campaign",
      "farm",
    ]);
    // cold is short by default, and the first cold bonus is Beira's
    expect(rows()[2].title).toBe("+10% cold resistance, act 1");
  });
  it("puts prices and listings that need you first", () => {
    const alert = {
      ns: "ITEM" as const,
      name: "Vaal Orb",
      when: "falls" as const,
      amount: 5,
      currency: "exalted" as const,
      hit: { at: now - 1000, ex: 4 },
    };
    const list = rows(
      { alerts: [alert, { ...alert, name: "Chaos Orb" }], character },
      { sales: [sale("Ring", true), sale("Belt", true), sale("Bow", false)] },
    );
    expect(list.slice(0, 2)).toMatchObject([
      { id: "alerts", title: "Vaal Orb is at 4 ex", now: true },
      { id: "sales", title: "Ring, 5 chaos", now: true },
    ]);
    expect(list[0].why).toBe(
      "That is under your 5 exalted. 1 more alert went off.",
    );
    expect(list[1].why).toBe(
      "Check the price again. 1 more listing needs a look.",
    );
    const old = { ...alert, hit: { at: now - 2 * 864e5, ex: 4 } };
    expect(rows({ alerts: [old, { ...alert, hit: null }] })[0].id).toBe(
      "import",
    );
    expect(rows({}, { sales: [sale("Bow", false)] })[0].id).toBe("import");
  });
  it("shows the next upgrade and points, and asks for a fresh import", () => {
    const list = rows(
      {
        character,
        level: 83,
        res: { cold: 2, chaos: -15, lightning: 75, fire: 75 },
        guide,
        targetTree: { name: "x", importedAt: 0, specs: [], pick: 0 },
      },
      {
        upgrades: [
          {
            id: "a",
            group: "cheap",
            title: "Put a Glacial Rune in your boots",
            why: "",
            because: "",
            gains: [{ el: "cold", from: 2, to: 14 }],
          },
          {
            id: "b",
            group: "gear",
            title: "Replace your belt",
            why: "",
            because: "",
            gains: [],
          },
        ],
        passive: { name: "Nightblade", points: "3 points", why: "crit" },
      },
    );
    expect(list.map((r) => r.id).slice(0, 3)).toEqual([
      "reimport",
      "upgrade",
      "passive",
    ]);
    expect(list[1].why).toBe("Cold 2% to 14%. After that: replace your belt.");
    const step = (title: string) => ({
      id: title,
      group: "cheap" as const,
      title,
      why: "",
      because: "",
      gains: [],
    });
    // what you only take out has its own row, and is no part of the trip
    const [spirit, trip] = rows(
      { character, level: 83 },
      {
        upgrades: [
          "spirit-fit",
          "Rune one",
          "Rune two",
          "Replace your belt",
        ].map(step),
        trip: { steps: 2, title: "Two runes", why: "Both.", brings: "" },
      },
    ).filter((r) => ["upgrade", "spirit"].includes(r.id));
    expect(spirit.to).toEqual({ tab: "character", view: "gems" });
    expect(trip).toMatchObject({
      title: "Two runes",
      why: "Both. After that: replace your belt.",
    });
    expect(list[2]).toMatchObject({
      title: "Nightblade, 3 points",
      why: "Crit.",
    });
  });
  it("drops what is done", () => {
    const list = rows(
      {
        character,
        level: 80,
        guide,
        res: { cold: 75, chaos: 40, lightning: 75, fire: 75 },
        targetTree: { name: "x", importedAt: 0, specs: [], pick: 0 },
      },
      { passive: "done", tier: 15 },
    );
    expect(list.map((r) => r.id)).toEqual(["farm"]);
    expect(list[0].why).toContain("Run tier 8.");
  });
  it("asks once for the rest of a build loaded by an older version", () => {
    const targetTree = { name: "x", importedAt: 0, specs: [], pick: 0 };
    const id = (cfg: Partial<GloamConfig>) => rows(cfg).map((r) => r.id);
    expect(id({ character, targetTree })).toContain("guide");
    expect(id({ character, targetTree, guide })).not.toContain("guide");
    expect(id({ targetTree })).not.toContain("guide");
  });
});

describe("endgame row", () => {
  const path = {
    name: "Breach",
    step: "Finish five Breaches",
    why: "It pays by the monster.",
  };
  it("names the next step of your path, once you run maps", () => {
    const row = (tier: number) =>
      rows({}, { tier, path }).find((r) => r.id === "path");
    expect(row(0)).toBeUndefined();
    expect(row(8)!.title).toBe("Breach: finish five Breaches");
  });
});

describe("atlas row", () => {
  const atlas = { name: "Dark Depths", tree: "Abyss tree", why: "Next." };
  const row = (...a: Parameters<typeof rows>) =>
    rows(...a).find((r) => r.id === "atlas");
  it("asks for your points first, then names the next one", () => {
    expect(row({}, { tier: 0, atlas })).toBeUndefined();
    expect(row({}, { tier: 8, atlas })!.title).toBe(
      "Mark the atlas points you have",
    );
    expect(
      row({ atlas: { farm: null, taken: [1], shut: [] } }, { tier: 8, atlas })!
        .title,
    ).toBe("Dark Depths, Abyss tree");
  });

  it("asks for resistances nobody told it, and tells of a changed build", () => {
    const list = rows({
      character,
      level: 80,
      follow: {
        link: "https://poe.ninja/x",
        name: "SiahZ",
        checkedAt: now,
        mark: "a",
        news: { at: now, lines: ["New skills: A", "B"], mark: "b", code: "" },
      },
    });
    expect(list[0]).toMatchObject({
      id: "news",
      title: "SiahZ changed the build",
      why: "New skills: A. 1 more change.",
    });
    expect(list.find((r) => r.id === "sheet")?.title).toBe(
      "Tell it your lightning, fire resistance",
    );
  });
});
