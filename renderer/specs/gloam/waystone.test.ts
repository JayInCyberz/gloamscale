import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam } from "@/web/gloam/config";
import { paysOf, readWaystone } from "@/web/gloam/maps";
import { build, presetsFor, wayFor } from "@/web/gloam/regex";
import { styleOf } from "@/web/gloam/style";
import { markMod, waystoneFor } from "@/web/gloam/my-waystone";

const way = (...mods: string[]) =>
  parseClipboard(
    `Item Class: Waystones\nRarity: Rare\nDire Trail\nWaystone (Tier 15)\n--------\nMonster Level: 79\nRevives Available: 1\nPack Size: +17%\nItem Rarity: +28%\nWaystone Drop Chance: +75%\n--------\nItem Level: 79\n--------\n${mods
      .map((m) => `{ Suffix Modifier "X" (Tier: 1) }\n${m}`)
      .join("\n")}`,
  )._unsafeUnwrap();

beforeAll(async () => {
  setupTests();
  await init("en");
});

describe("a waystone on the Item page", () => {
  const res = { fire: 75, cold: 75, lightning: 75, chaos: 40 };
  const against = (...mods: string[]) =>
    readWaystone(way(...mods), res).dangers.map((d) => d.text);
  it("says what the damage mods make of a hit together", () => {
    const low = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    const fire = "Monsters deal 30% of Damage as Extra Fire";
    const light = "Monsters deal 30% of Damage as Extra Lightning";
    const all = "25% increased Monster Damage";
    const more = (r: typeof res | typeof low, ...m: string[]) =>
      readWaystone(way(...m), r).together;
    // 1.25 x (1 + 0.3 x 0.62 + 0.3 x 0.98)
    expect(more(low, fire, light, all)).toBeCloseTo(0.85, 2);
    expect(more(res, fire, light, all)).toBeCloseTo(0.4375, 3);
    expect(
      more(res, fire, "Monster Damage Penetrates 15% Elemental Resistances"),
    ).toBeCloseTo(0.12, 3);
    // a single mod already says it all
    expect(more(low, fire)).toBeUndefined();
    expect(more(low, all)).toBeUndefined();
  });
  it("judges the mods that come off a bone", () => {
    expect(against("Monsters inflict 1 Grasping Vine on Hit")).toEqual([
      "Grasping vines",
    ]);
    expect(
      against(
        "Players have 3% less Movement and Skill Speed for each time they've used a Skill Recently",
      ),
    ).toEqual(["Slower with every skill"]);
    expect(
      against(
        "Natural Rare Monsters in Area Eat the Souls of slain Monsters in their Presence\nPlayers steal the Eaten Souls of Slain Rare Monsters in Area",
      ),
    ).toEqual(["Rares eat souls"]);
  });
  it("says what it pays", () => {
    const pays = paysOf(
      way(
        "Area contains 16(14-18) additional Abysses\nArea is overrun by the Abyssal\n3 additional Rare Monsters are spawned from Abysses",
      ),
    );
    expect(pays).toContain("16 extra Abysses");
    expect(pays).toContain("+28% item rarity");
    expect(pays).toContain("+17% pack size");
  });
  it("goes by what you said about a mod", () => {
    const cfg = defaultGloam();
    Object.assign(cfg.res, { fire: 75, cold: 75, lightning: 75, chaos: 75 });
    const item = way(
      "Monsters inflict 1 Grasping Vine on Hit",
      "20% increased amount of Magic Chests",
    );
    const read = () => waystoneFor(cfg, item);
    expect(read().title).toBe("Safe to run");
    const [vines] = read().dangers;
    markMod(cfg, vines.ref!, "never");
    expect(read()).toMatchObject({ title: "Skip this one", tone: "low" });
    expect(read().why).toContain("You never run this mod.");
    markMod(cfg, vines.ref!, "fine");
    expect(read().dangers[0]).toMatchObject({ weight: 0, mark: "fine" });
    markMod(cfg, vines.ref!, null);
    // one the app says nothing about
    const [chests] = read().others;
    markMod(cfg, chests.ref, "never");
    expect(read().dangers.map((d) => d.text)).toContain(chests.text);
    expect(read().others).toEqual([]);
  });
  it("hides in the stash what you never run", () => {
    const cfg = defaultGloam();
    Object.assign(cfg.res, { fire: 20, cold: 75, lightning: 75, chaos: 75 });
    const text = () => {
      const safe = presetsFor(cfg, styleOf(cfg)).find(
        (p) => p.name === "Safe for me",
      )!;
      return build(wayFor(cfg.mapRules), safe.picks).text;
    };
    expect(text()).toContain("as extra fi");
    const item = way(
      "Monsters deal 20% of Damage as Extra Fire",
      "Players are periodically Cursed with Temporal Chains",
      "20% increased amount of Magic Chests",
    );
    const read = waystoneFor(cfg, item);
    for (const m of [...read.dangers, ...read.others])
      markMod(cfg, m.ref!, /fire/i.test(m.text) ? "fine" : "never");
    // the list has the curse, and the chests come as their own words
    expect(text()).not.toContain("as extra fi");
    expect(text()).toContain("temporal");
    const chests = /!.*\|([^|"]+)"/.exec(text())![1];
    expect("20% increased amount of magic chests").toContain(chests);
    expect(chests.length).toBeGreaterThan(10);
  });
});
