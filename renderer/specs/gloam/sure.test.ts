import { describe, expect, it } from "vitest";
import { without } from "@/web/gloam/sure";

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
});
