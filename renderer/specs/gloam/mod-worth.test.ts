import { expect, it, vi } from "vitest";
import { modWorth, sayWorth } from "@/web/gloam/mod-worth";
import type { GloamConfig } from "@/web/gloam/config";

const tried = vi.hoisted(() => vi.fn());
vi.mock("@/web/gloam/full-damage", () => ({
  triedOn: tried,
  meOf: () => ({}),
}));

const TEXT = `Item Class: Daggers
Rarity: Rare
Gale Thorn
Crescent Dagger
--------
Item Level: 81
--------
{ Implicit Modifier }
Ambushing Strikes are Lunaris Boosted
--------
{ Prefix Modifier "Razor-sharp" (Tier: 3) }
Adds 20(18-22) to 33(30-36) Physical Damage
{ Suffix Modifier "of Both" (Tier: 2) }
+20(15-25) to Dexterity
+9(7-10) to Maximum Darkness
(Darkness is spent)`;
const cfg = { character: { code: "x" } } as GloamConfig;
const on = { slot: "Set I main hand", text: TEXT };

it("says what each mod of a piece adds on your whole build", () => {
  // with all of it twice the damage; without the prefix half as much again
  tried.mockImplementation((_c, [{ text }], kind) =>
    kind === "guard"
      ? 0
      : !text.includes("Physical")
        ? 0.5
        : !text.includes("Darkness")
          ? 0.99
          : 1,
  );
  const worth = modWorth(cfg, on)!;
  expect(worth.map((w) => w.lines.length)).toEqual([1, 1, 3]);
  expect(sayWorth(worth, "Adds 20 to 33 Physical Damage")).toEqual({
    words: "+33% damage",
    rating: "good",
    first: true,
  });
  // both lines of one mod go together, and its number stands once
  expect(sayWorth(worth, "+20 to Dexterity")).toMatchObject({
    words: "+0.5% damage",
    rating: "bad",
    first: true,
  });
  expect(sayWorth(worth, "+9 to Maximum Darkness")!.first).toBe(false);
  // no number for what changes nothing, and for what isn't on it
  expect(sayWorth(worth, "Ambushing Strikes are Lunaris Boosted")).toBeNull();
  expect(sayWorth(worth, "+30 to maximum Life")).toBeNull();
});

it("waits for all of it, and says nothing without a build", () => {
  tried.mockImplementation((_c, [{ text }]) => (text === TEXT ? 1 : undefined));
  expect(modWorth(cfg, on)).toBeUndefined();
  expect(modWorth({} as GloamConfig, on)).toBeNull();
  tried.mockReturnValue(null);
  expect(modWorth(cfg, on)).toBeNull();
});
