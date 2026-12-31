import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { sayBelt } from "@/web/gloam/belt";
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
