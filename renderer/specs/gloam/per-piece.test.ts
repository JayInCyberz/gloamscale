import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { evaluateFit, scoreMods, wornFrom } from "@/web/gloam/build";
import { defaultGloam } from "@/web/gloam/config";
import { hasCatch, resChange } from "@/web/gloam/gains";
import { growsWith, versusWorn } from "@/web/gloam/sheet";
import { whatIf } from "@/web/gloam/whatif";

const read = (kind: string, base: string, head: string, ...mods: string[]) =>
  parseClipboard(
    `Item Class: ${kind}\nRarity: ${head}\n${base}\n--------\nItem Level: 80\n--------\n${mods
      .map((m) => `{ Suffix Modifier "X" (Tier: 3) }\n${m}`)
      .join("\n")}`,
  )._unsafeUnwrap();
const PER =
  "+7% to Cold and Lightning Resistances per Equipped Item with a Fire Resistance Modifier";
const ring = () => {
  const text = `Item Class: Rings\nRarity: Unique\nSafrin's Resolve\nRing\n--------\nItem Level: 80\n--------\n{ Unique Modifier }\nYou can only Socket Ruby Jewels in this item\n+15 to all Attributes\n${PER}\n`;
  return parseClipboard(text)._unsafeUnwrap();
};

describe("resistance for every piece with a matching mod", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const me = () => {
    const cfg = defaultGloam();
    const on = (slot: string, kind: string, base: string, ...m: string[]) =>
      wornFrom(read(kind, base, "Rare\nDoom Loop", ...m), slot);
    cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    cfg.worn = [
      on("Left ring", "Rings", "Iron Ring", "+10% to Fire Resistance"),
      on("Right ring", "Rings", "Iron Ring", "+30% to Fire Resistance"),
      on("Belt", "Belts", "Rawhide Belt", "+30% to Fire Resistance"),
      on("Boots", "Boots", "Rawhide Boots", "+9% to all Elemental Resistances"),
      on("Helmet", "Helmets", "Rusted Greathelm", "+20 to maximum Life"),
      on(
        "Set II main hand",
        "Daggers",
        "Glass Shank",
        "+9% to Fire Resistance",
      ),
    ];
    return cfg;
  };
  it("counts the others you wear, and not the one it takes the place of", () => {
    const cfg = me();
    const mods = scoreMods(ring());
    const change = resChange(cfg, ["Left ring"], [{ slot: "Left ring", mods }]);
    expect(change).toEqual({ fire: -10, cold: 21, lightning: 21, chaos: 0 });
    const fit = evaluateFit(ring(), cfg, "Left ring");
    expect(fit.res.map((r) => [r.el, r.gain])).toEqual(
      expect.arrayContaining([
        ["cold", 21],
        ["fire", -10],
        ["lightning", 21],
      ]),
    );
    const row = versusWorn(ring(), cfg, fit).find((r) => r.now === 21);
    expect(row?.was).toBe(0);
    expect(growsWith(ring(), cfg, "Left ring")[0]).toBe(
      "It counts your right ring, belt, boots: 3 × 7% cold and lightning resistance. Every other piece with a fire resistance mod adds 7% more; a rune is no mod.",
    );
  });
  it("loses some when a matching piece goes", () => {
    const cfg = me();
    cfg.worn[0] = wornFrom(ring(), "Left ring");
    const res = whatIf(cfg, { Belt: null }, true).res;
    const of = (el: string) => res.find((r) => r.el === el)!;
    expect(of("lightning").to).toBe(2 - 7);
    expect(of("fire").to).toBe(38 - 30);
    // the same ring in hand is still the one you wear
    expect(evaluateFit(ring(), cfg).own).toBe(true);
  });
  it("knows that a piece can take a resistance from you", () => {
    const mods = scoreMods(
      read(
        "Body Armours",
        "Chieftain Cuirass",
        "Rare\nDoom Coat",
        "You have no Lightning Resistance",
      ),
    );
    const cfg = me();
    cfg.res.lightning = 60;
    const on = [{ slot: "Body armour", mods }];
    expect(resChange(cfg, [], on).lightning).toBe(-60);
    expect(hasCatch(["You can only Socket Ruby Jewels in this item"])).toBe(
      false,
    );
  });
});
