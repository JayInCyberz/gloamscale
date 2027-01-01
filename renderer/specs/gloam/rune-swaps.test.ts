import { beforeAll, describe, expect, it, vi } from "vitest";
import { init } from "@/assets/data";
import { defaultGloam } from "@/web/gloam/config";
import { pickOne } from "@/web/gloam/gains";
import {
  isBound,
  outIsBlind,
  pointless,
  rankRunes,
  runeDoes,
  worthBuying,
} from "@/web/gloam/rune-swaps";
import { setupTests } from "../vitest.setup";

const said = vi.hoisted(() => ({
  runes: {} as Record<string, string[] | undefined>,
  adds: {} as Record<string, number>,
}));
vi.mock("@/web/gloam/full-damage", () => ({
  skillsOf: () => ({ skills: [{}] }),
  pickSkill: () => ({}),
  runesIn: (_: unknown, __: unknown, slot: string) => said.runes[slot],
  runeAdds: (
    _: unknown,
    __: unknown,
    s: { slot: string; rune: string; at: number },
    kind = "runes",
  ) =>
    kind === "runes"
      ? 0
      : (said.adds[`${s.rune}@${s.at}`] ?? said.adds[s.rune] ?? 0),
}));
const PRICES: Record<string, number> = {
  "Storm Rune": 4,
  "Greater Storm Rune": 0.5,
  "Body Rune": 0.2,
  "Glacial Rune": 90,
};
const priceOf = (name: string) => PRICES[name] ?? null;
const gloves = () => {
  const cfg = defaultGloam();
  cfg.budgetEx = 20;
  cfg.character = { code: "x" } as typeof cfg.character;
  cfg.worn = [{ slot: "Gloves", name: "x", mods: [], category: "Gloves" }];
  return cfg;
};

describe("runes in what you wear", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("replaces the one you would miss least, and names the cheap ones", () => {
    said.runes = { Gloves: ["Desert Rune", "Iron Rune"] };
    said.adds = {
      "None@1": -0.05,
      "None@2": -0.01,
      "Greater Storm Rune": 0.06,
      "Storm Rune": 0.05,
      "Body Rune": 0.02,
      "Glacial Rune": 0.5,
    };
    const { slots, left } = rankRunes(gloves(), priceOf);
    expect(left).toBe(0);
    expect(slots[0].out?.rune).toBe("Iron Rune");
    // the plain Storm costs more than the greater one, the Glacial too much
    expect(slots[0].tries.map((t) => t.rune)).toEqual([
      "Greater Storm Rune",
      "Body Rune",
    ]);
  });
  it("fills an empty socket first, and leaves what no number shows", () => {
    said.runes = { Gloves: ["Rune of Renown", "None"] };
    said.adds = { "Body Rune": 0.02 };
    const [slot] = rankRunes(gloves(), priceOf).slots;
    expect(slot.out).toBeNull();
    expect(slot.blind.map((b) => b.rune)).toEqual(["Rune of Renown"]);
    said.runes = { Gloves: ["Rune of Renown", "Iron Rune"] };
    said.adds = { "None@2": -0.03 };
    expect(rankRunes(gloves(), priceOf).slots[0].out?.rune).toBe("Iron Rune");
  });
  it("tries just one, whatever it costs and does", () => {
    said.runes = { Gloves: ["Iron Rune"] };
    said.adds = { "None@1": -0.05, "Glacial Rune": -0.02 };
    const { slots } = rankRunes(gloves(), priceOf, "Glacial Rune");
    expect(slots[0].tries.map((t) => [t.rune, t.gain.survival])).toEqual([
      ["Glacial Rune", -0.02],
    ]);
  });
  it("gives each line of a rune its own number", () => {
    const does = (rune: string, kind: string) => runeDoes(rune, kind);
    expect(does("Rune of the Prism", "Body Armour")).toBe(
      "+20% to all Elemental Resistances, -10% to all Maximum Elemental Resistances",
    );
    expect(does("Rune of the Blossom", "Body Armour")).toBe(
      "+50 to Spirit, -1 to Spirit per 2 Levels",
    );
    expect(does("Warding Rune of Equinox", "Wand")).toContain(
      "60% less Mana Regeneration Rate",
    );
    expect(does("Idol of Thruldana", "Dagger")).toBe(
      "Targets can be affected by +1 of your Poisons at the same time, Poisons you inflict deal Damage 10% slower",
    );
  });
  it("turns minutes and milliseconds into seconds", () => {
    expect(runeDoes("Rebirth Rune", "Helmet")).toBe(
      "Regenerate 0.4% of maximum Life per second",
    );
    expect(runeDoes("Carved Majesty", "Gloves")).toContain("for 4 seconds");
    expect(runeDoes("Greater Rune of Tithing", "Helmet")).toBe(
      "1 to 100 Lightning Thorns damage",
    );
  });
  it("waits until all is known", () => {
    said.runes = {};
    expect(rankRunes(gloves(), priceOf)).toEqual({ slots: [], left: 1 });
  });
  it("knows what isn't worth buying", () => {
    expect(pointless("Storm Rune", 4, priceOf)).toBe(true);
    expect(pointless("Greater Storm Rune", 0.5, priceOf)).toBe(false);
    const t = (rune: string, survival: number, ex: number) => ({
      rune,
      does: "",
      ex,
      gain: { damage: 0, survival },
    });
    expect(
      worthBuying([t("b", 0.1, 5), t("a", 0.2, 3), t("c", 0.05, 1)]).map(
        (x) => x.rune,
      ),
    ).toEqual(["a", "c"]);
  });
  it("says what one does", () => {
    expect(runeDoes("Greater Storm Rune", "Gloves")).toBe(
      "+18% to Lightning Resistance",
    );
    expect(runeDoes("Craiceann's Rune of Warding", "Body Armour")).toBe(
      "50% reduced effect of Curses on you",
    );
  });
});

describe("the one to buy", () => {
  it("is the most you get before the money buys clearly less", () => {
    const t = (rune: string, survival: number, ex: number) => ({
      rune,
      ex,
      gain: { damage: null, survival },
    });
    const list = [t("dear", 0.2, 100), t("good", 0.14, 3), t("small", 0.03, 1)];
    expect(pickOne(list)?.rune).toBe("good");
    expect(pickOne([])).toBeUndefined();
  });
  it("never takes out a rune no number can judge without a word", () => {
    const slot = (out: string | null) => ({
      slot: "Gloves",
      out: out ? { rune: out, does: "" } : null,
      tries: [],
      blind: [{ rune: "Rune of Renown", does: "" }],
    });
    expect(outIsBlind(slot("Rune of Renown"))).toBe(true);
    expect(outIsBlind(slot("Iron Rune"))).toBe(false);
    expect(outIsBlind(slot(null))).toBe(false);
  });
  it("leaves what stays in for good alone", () => {
    expect(isBound("Legacy of Wanderlust")).toBe(true);
    expect(isBound("Storm Rune")).toBe(false);
    const bound = "Legacy of Deathblow";
    said.adds = { "None@1": 0, "None@2": -0.03, "Greater Storm Rune": 0.06 };
    said.runes = { Gloves: [bound, "Iron Rune"] };
    expect(rankRunes(gloves(), priceOf).slots[0].out?.rune).toBe("Iron Rune");
    said.runes = { Gloves: [bound] };
    expect(rankRunes(gloves(), priceOf).slots).toEqual([]);
  });
});
