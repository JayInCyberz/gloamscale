import { expect, it } from "vitest";
import { remakes } from "@/web/gloam/remake";

const listed: Record<string, number> = {
  "Winter's Bite/Glass Shank": 10,
  "Winter's Bite/Runeforged Glass Shank": 120,
  // not worth the work
  "Goldrim/Felt Cap": 1,
  "Goldrim/Runemastered Felt Cap": 12,
  "Agnar/Vampiric Longsword": 5,
  "Agnar/Runemastered Vampiric Longsword": 400,
  // nobody sells it remade
  "Viper's Pledge/Bloodletting Dagger": 2,
};
const priceOf = (n: string, b: string) => listed[`${n}/${b}`] ?? null;
const partOf = (n: string) =>
  n === "Verisium" ? 0.02 : n === "Exceptional Verisium" ? 2 : 10;

it("names uniques that sell for clearly more remade", () => {
  const rows = remakes(priceOf, partOf);
  expect(rows.map((r) => r.name)).toEqual(["Agnar", "Winter's Bite"]);
  // 4,000 Verisium, 30 Exceptional Verisium and the Crest
  expect(rows[0]).toMatchObject({ buy: 5, metal: 150, brings: 400, forms: 4 });
  expect(rows[1].needs).toBe("Olroth's Crest of the Sun, 3,000 Verisium");
  expect(rows[1].gain).toBeCloseTo(40 / 80);
});
it("says nothing without a price for the Crest", () => {
  expect(remakes(priceOf, () => null)).toEqual([]);
});
it("counts an ore that makes one from nothing", () => {
  const rows = remakes(
    (n) => (n === "Duality" ? 90 : null),
    (n) => (n === "Warding Starlit Ore" ? 50 : 10),
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: "Duality", base: "", metal: 50 });
  expect(rows[0].gain).toBeCloseTo(0.8);
});
