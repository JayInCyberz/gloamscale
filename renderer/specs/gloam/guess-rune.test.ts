import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { jewelFit, sayJewel } from "@/web/gloam/jewel-gains";
import {
  guessRunes,
  outIsBlind,
  rankRunes,
  runeGives,
  sayKinds,
} from "@/web/gloam/rune-swaps";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const HELMET = (sockets: string, runes = "") => `Item Class: Helmets
Rarity: Rare
Doom Crown
Avian Mask
--------
Evasion Rating: 100
Energy Shield: 30
--------
Sockets: ${sockets}
--------
Item Level: 75
--------${runes}
{ Prefix Modifier "Hale" (Tier: 5) }
+60 to maximum Life
{ Suffix Modifier "of Ice" (Tier: 5) }
+20% to Cold Resistance`;
const DAGGER = `Item Class: Daggers
Rarity: Rare
Foe Bite
Glass Shank
--------
Physical Damage: 14-40
Critical Hit Chance: 15.00%
Attacks per Second: 1.60
--------
Sockets: S
--------
Item Level: 78
--------
{ Prefix Modifier "Heavy" (Tier: 7) }
45% increased Physical Damage`;
const wear = (texts: Record<string, string>) => {
  const cfg = defaultGloam();
  cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
  cfg.worn = Object.entries(texts).map(([slot, t]) =>
    wornFrom(parseClipboard(t)._unsafeUnwrap(), slot),
  );
  return cfg;
};
const rune = (cfg: ReturnType<typeof wear>, name: string) =>
  rankRunes(cfg, () => 1.5, name).slots;

describe("a rune without a build code", () => {
  it("counts in an empty socket", () => {
    const [s] = rune(wear({ Helmet: HELMET("S ") }), "Greater Storm Rune");
    expect(s.slot).toBe("Helmet");
    expect(s.out).toBeNull();
    expect(s.tries[0].does).toBe("+18% to Lightning Resistance");
    expect(s.tries[0].gain.survival).toBeGreaterThan(0.03);
  });
  it("takes off what the old one gave", () => {
    const fire = HELMET("S ", "\n+18% to Fire Resistance (rune)\n--------");
    const [empty] = rune(wear({ Helmet: HELMET("S ") }), "Greater Storm Rune");
    const [full] = rune(wear({ Helmet: fire }), "Greater Storm Rune");
    expect(full.out?.does).toBe("+18% to Fire Resistance");
    expect(full.tries[0].gain.survival!).toBeLessThan(
      empty.tries[0].gain.survival! - 0.02,
    );
  });
  it("holds nothing against a rune no number shows", () => {
    const fire = HELMET("S ", "\n+18% to Fire Resistance (rune)\n--------");
    const [s] = rune(wear({ Helmet: fire }), "Rune of Reach");
    expect(s.tries[0].gain).toMatchObject({ damage: 0, survival: 0 });
  });
  it("says what a rune gives on each kind of piece", () => {
    const gives = runeGives("Greater Rebirth Rune");
    expect(gives.map((g) => g.on)).toEqual([
      "Weapons you attack with",
      "Wands and staves",
      "Armour, shields and foci",
    ]);
    expect(sayKinds(["Gloves"])).toBe("Gloves");
    expect(sayKinds(["Spear", "Warstaff"])).toBe("Spears and quarterstaves");
  });
  it("counts damage on a weapon", () => {
    const [s] = rune(wear({ "Set I main hand": DAGGER }), "Greater Storm Rune");
    expect(s.tries[0].does).toMatch(/^Adds 1 to 30 Lightning Damage$/);
    expect(s.tries[0].gain.damage).toBeGreaterThan(0.1);
  });
  it("leaves out pieces without a socket and runes that don't fit", () => {
    const cfg = wear({
      "Set I main hand": DAGGER.replace(/Sockets.*\n-+\n/, ""),
    });
    expect(rune(cfg, "Greater Storm Rune")).toEqual([]);
    expect(rune(wear({ Helmet: HELMET("S ") }), "No Such Rune")).toEqual([]);
  });
});
describe("a jewel without a build code", () => {
  const jewel = (lines: string[]) =>
    parseClipboard(`Item Class: Jewels
Rarity: Rare
Ghoul Spark
Emerald
--------
Item Level: 78
--------
${lines.map((l) => `{ Suffix Modifier "X" (Tier: 1) }\n${l}`).join("\n")}`)._unsafeUnwrap();
  it("counts what shows on your weapon", () => {
    const fit = jewelFit(
      wear({ "Set I main hand": DAGGER }),
      jewel([
        "3% increased Attack Speed",
        "16% increased Critical Damage Bonus",
      ]),
    )!;
    expect(fit.guess).toBe(true);
    expect(fit.gain.damage).toBeGreaterThan(0.03);
    expect(fit.gain.damage).toBeLessThan(0.15);
    expect(sayJewel(fit)).toContain("the weakest jewel you wear");
  });
  it("makes up nothing for the rest", () => {
    const cfg = wear({ "Set I main hand": DAGGER });
    expect(
      jewelFit(cfg, jewel(["11% increased Damage with Bows"])),
    ).toBeUndefined();
  });
});

describe("all runes without a build code", () => {
  const price = (n: string) =>
    ({
      "Greater Storm Rune": 1.5,
      "Greater Body Rune": 1.5,
      "Rune of the Prism": 1,
      "Greater Desert Rune": 90,
    })[n] ?? null;
  it("tries those your budget buys, without the ones that cost you", () => {
    const cfg = { ...wear({ Helmet: HELMET("S ") }), budgetEx: 20 };
    const [s] = guessRunes(cfg, price);
    const names = s.tries.map((t) => t.rune);
    expect(names).toContain("Greater Storm Rune");
    // -10% to maximum resistances has no number here
    expect(names).not.toContain("Rune of the Prism");
    expect(names).not.toContain("Greater Desert Rune");
  });
  it("marks a full socket whose rune no number shows", () => {
    const out = (line: string) =>
      outIsBlind(
        guessRunes(
          wear({ Helmet: HELMET("S ", `\n${line} (rune)\n--------`) }),
          price,
        )[0],
      );
    expect(out("+12% to Fire Resistance")).toBe(false);
    expect(out("8% increased Cooldown Recovery Rate")).toBe(true);
  });
});
