import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { beltFacts, sayBelt } from "@/web/gloam/belt";
import { defaultGloam } from "@/web/gloam/config";

const flask = (base: string, says: string) =>
  `Item Class: ${/Life|Mana/.exec(base)![0]} Flasks\nRarity: Normal\n${base}\n--------\n${says}\nConsumes 10 of 75 Charges on use\nCurrently has 75 Charges\n--------\nItem Level: 60\n--------\nRight click to drink. Can only hold charges while in belt. Refill at Wells or by killing monsters.\n`;
const charm = (base: string) =>
  `Item Class: Charms\nRarity: Normal\n${base}\n--------\nLasts 4 Seconds\nConsumes 20 of 40 Charges on use\nCurrently has 40 Charges\n--------\nItem Level: 60\n--------\nUsed automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.\n`;

describe("flasks and charms", () => {
  beforeEach(() => setupTests());
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const cfg = () => ({
    ...defaultGloam(),
    res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
  });
  const say = (text: string, level = 84, c = cfg()) =>
    sayBelt(parseClipboard(text)._unsafeUnwrap(), c, level);

  const facts = (text: string, pool = {}) =>
    beltFacts(parseClipboard(text)._unsafeUnwrap(), pool);
  it("works out what a use gives and how soon the next is there", () => {
    const own = flask(
      "Ultimate Life Flask",
      "Recovers 460 (augmented) Life over 3 Seconds",
    );
    expect(facts(own, { Life: 1840 })).toEqual([
      "One use gives 460 life in 3 seconds, 25% of yours.",
      "Full, it holds 7 uses.",
    ]);
    const magic = own
      .replace("Normal", "Magic")
      .replace(
        "\nRight click",
        `\n{ Prefix Modifier "Seething" (Tier: 1) }\nInstant Recovery\n50% reduced Amount Recovered\n{ Suffix Modifier "of the Foliage" (Tier: 2) }\nGains 0.2(0.17-0.2) Charges per Second\n--------\nRight click`,
      );
    expect(facts(magic)).toEqual([
      "One use gives 460 life at once.",
      "Full, it holds 7 uses.",
      "It fills by itself, one use every 50 seconds, also in a boss fight with nothing to kill.",
    ]);
    const small = magic.replace("Ultimate", "Gargantuan");
    expect(say(small)).toContain("this one gives 460 at once.");
    expect(say(small)).not.toContain("white one");
    expect(facts(charm("Thawing Charm"))).toEqual(["Full, it holds 2 uses."]);
  });
  it("names the best flask for the level", () => {
    const old = flask("Giant Life Flask", "Recovers 340 Life over 4 Seconds");
    expect(say(old)).toContain("Ultimate Life Flask: 920 life in 3 seconds");
    expect(say(old, 25)).toContain("the best kind of life flask");
    expect(say(old, 10)).toContain("from level 23");
    const mana = flask(
      "Ultimate Mana Flask",
      "Recovers 310 Mana over 3 Seconds",
    );
    expect(say(mana)).toContain("the best kind of mana flask");
  });

  it("holds a charm against your resistances", () => {
    expect(say(charm("Topaz Charm"))).toBe(
      "When lightning hits you, it adds 25% for a few seconds. From 2% to 27%, lightning hits do about 26% less to you. It is the charm for the resistance you lack most.",
    );
    expect(say(charm("Sapphire Charm"))).toContain("a Topaz Charm does more");
    const capped = {
      ...cfg(),
      res: { fire: 75, cold: 75, lightning: 75, chaos: 75 },
    };
    expect(say(charm("Topaz Charm"), 84, capped)).toBe(
      "Your lightning resistance is at its cap already, so it adds nothing.",
    );
    expect(say(charm("Thawing Charm"))).toContain("freeze");
  });
});
