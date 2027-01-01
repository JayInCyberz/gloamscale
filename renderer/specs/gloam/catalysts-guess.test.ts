import { beforeAll, expect, it } from "vitest";
import { setupTests } from "../vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { defaultGloam, wornFrom } from "@/web/gloam/build";
import { rankCatalysts } from "@/web/gloam/catalysts";

beforeAll(async () => {
  setupTests();
  await init("en");
});
const ring = (top = "") => `Item Class: Rings
Rarity: Rare
Grim Loop
Ruby Ring
--------
${top}Item Level: 80
--------
{ Implicit Modifier }
+28% to Fire Resistance
--------
{ Prefix Modifier "X" (Tier: 3) }
+60 to maximum Life
{ Suffix Modifier "Y" (Tier: 3) }
+22% to Cold Resistance`;
const wear = (text: string) => ({
  ...defaultGloam(),
  res: { fire: 38, cold: 41, lightning: 2, chaos: 16 },
  panelStats: { Life: 1500 },
  worn: [wornFrom(parseClipboard(text)._unsafeUnwrap(), "Left ring")],
});

it("tries catalysts off your panel, without a build code", () => {
  const { slots, left } = rankCatalysts(wear(ring()), () => 1, 20);
  expect(left).toBe(0);
  // what is built into the ring grows too
  expect(slots[0].rows.map((r) => r.name)).toEqual([
    "Xoph's Catalyst",
    "Tul's Catalyst",
    "Flesh Catalyst",
  ]);
  expect(slots[0].rows[0].gain.survival).toBeGreaterThan(0.01);
});
it("leaves a ring that has quality alone", () => {
  const has = ring("Quality (Life Modifiers): +20% (augmented)\n--------\n");
  const { slots } = rankCatalysts(wear(has), () => 1, 20);
  expect(slots[0].rows).toEqual([]);
});
