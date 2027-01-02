import { expect, it } from "vitest";
import { forgedText, forgeOf, sayTrade } from "@/web/gloam/forge";

it("knows what the Verisium Anvil gives and takes", () => {
  const low = forgeOf("Spiral Wraps")!;
  expect(low).toMatchObject({ metal: "Verisium", amount: 60, free: true });
  expect(low.then[3]).toBe(24);
  const high = forgeOf("Abyssal Cuirass")!;
  expect(high.free).toBe(false);
  expect(sayTrade(high)).toBe("armour 570 to 248");
  expect(high.then[3]).toBe(301);
  expect(forgeOf("Sacrificial Regalia")!.metal).toBe("Exceptional Verisium");
  // weapons and jewellery can't be forged, nor what is forged already
  expect(forgeOf("Crescent Dagger")).toBeNull();
  expect(forgeOf("Ruby Ring")).toBeNull();
  expect(forgeOf("Runeforged Spiral Wraps")).toBeNull();
});
it("puts the piece on its new base and drops the old sums", () => {
  const text =
    "Rarity: Rare\nDusk Grip\nSpiral Wraps\n--------\nEvasion Rating: 120\nEnergy Shield: 60 (augmented)\n--------\n+10 to maximum Life";
  expect(forgedText(text, "Spiral Wraps")).toBe(
    "Rarity: Rare\nDusk Grip\nRuneforged Spiral Wraps\n--------\n--------\n+10 to maximum Life",
  );
});
