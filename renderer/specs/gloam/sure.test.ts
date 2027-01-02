import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { setCraftData } from "@/web/gloam/craft";
import { modOn, rankSure, withMod, without } from "@/web/gloam/sure";
import { setTiers } from "@/web/gloam/tiers";
import { setupTests } from "../vitest.setup";

beforeAll(async () => {
  setupTests();
  await init("en");
  const data = (name: string) =>
    JSON.parse(readFileSync(`public/data/gloam/${name}.json`, "utf8"));
  setCraftData(data("craft"));
  setTiers(data("tiers"));
});

const RING = `Item Class: Rings
Rarity: Rare
Grim Loop
Topaz Ring
--------
Item Level: 75
--------
{ Implicit Modifier }
+25% to Lightning Resistance (implicit)
--------
{ Prefix Modifier "Hale" (Tier: 5) }
+60 to maximum Life
{ Suffix Modifier "of Two" (Tier: 1) }
+20 to Dexterity
+20 to Intelligence
--------
Note: ~price 5 exalted`;

describe("sure mods on your own pieces", () => {
  it("takes one mod off at a time", () => {
    const outs = without(RING);
    expect(outs.map((o) => o.mod)).toEqual([
      "+60 to maximum Life",
      "+20 to Dexterity, +20 to Intelligence",
    ]);
    expect(outs[0].text).not.toContain("maximum Life");
    expect(outs[0].text).toContain("+20 to Intelligence");
    expect(outs[1].text).not.toContain("Dexterity");
    for (const o of outs) {
      // what is built in stays, and so does the rest of the text
      expect(o.text).toContain("Lightning Resistance");
      expect(o.text).toContain("Note: ~price 5 exalted");
    }
  });
  it("puts one mod more on a piece, and says nothing of one without mods", () => {
    const text =
      'Iron Ring\n--------\n{ Suffix Modifier "x" }\n+10 to Strength';
    const more = withMod(text, ["+(10-20)% to Fire Resistance"]);
    expect(more.split("\n").slice(2, 5)).toEqual([
      '{ Prefix Modifier "" }',
      "+15% to Fire Resistance",
      '{ Suffix Modifier "x" }',
    ]);
    expect(
      modOn(defaultGloam(), { slot: "Left ring", text: "Iron Ring" }, ["x"]),
    ).toBeNull();
  });
  it("weighs them on a dagger read in, without a build code", () => {
    const DAGGER = `Item Class: Daggers
Rarity: Rare
Foe Bite
Glass Shank
--------
Physical Damage: 14-40
Cold Damage: 5-9
Critical Hit Chance: 15.00%
Attacks per Second: 1.60
--------
Item Level: 78
--------
{ Prefix Modifier "Heavy" (Tier: 7) }
45% increased Physical Damage
{ Prefix Modifier "Frosted" (Tier: 8) }
Adds 5 to 9 Cold Damage
{ Suffix Modifier "of the Fox" (Tier: 7) }
+10 to Dexterity
{ Suffix Modifier "of Light" (Tier: 4) }
+8 to Light Radius`;
    const cfg = defaultGloam();
    cfg.res = { fire: 38, cold: 41, lightning: 2, chaos: 16 };
    const item = parseClipboard(DAGGER)._unsafeUnwrap();
    const slot = "Set I main hand";
    cfg.worn = [wornFrom(item, slot)];
    const { rows, left } = rankSure(
      cfg,
      { [slot]: DAGGER },
      (n) =>
        /^Perfect Essence of (Ice|Flames)$|^Transcendent Alloy$/.test(n)
          ? 6
          : null,
      20,
    );
    expect(left).toBe(0);
    const ice = rows.find((r) => r.name === "Perfect Essence of Ice")!;
    expect(ice.of).toBe(4);
    // one of the damage mods would hurt most
    expect(ice.worst.mod).toMatch(/Damage$/);
    expect(ice.worst.gain.damage).toBeLessThan(ice.gain.damage!);
    // 18% more, less a quarter of what goes each time
    expect(ice.gain.damage).toBeLessThan(0.17);
    expect(ice.gain.damage).toBeGreaterThan(0.01);
    expect(ice.gain.whole).toBe(false);
    // what raises the dagger itself is tried on the dagger; here it costs more
    // than it brings, until nothing much is left to lose
    expect(rows.some((r) => r.name === "Transcendent Alloy")).toBe(false);
    const plain = DAGGER.replace(/\{[^\n]*\nAdds 5 to 9 Cold Damage\n/, "");
    cfg.worn = [wornFrom(parseClipboard(plain)._unsafeUnwrap(), slot)];
    const alloy = rankSure(
      cfg,
      { [slot]: plain },
      (n) => (n === "Transcendent Alloy" ? 6 : null),
      20,
    ).rows[0];
    expect(alloy.lines).toContain("(15-20)% increased Physical Damage");
    expect(alloy.gain.damage).toBeGreaterThan(0.01);
  });
});
