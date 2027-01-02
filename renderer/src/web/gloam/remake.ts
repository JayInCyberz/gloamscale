// Uniques bought plain and sold remade at the Verisium Anvil: where the average
// price of the remade one is clearly above the plain one, its Crest and the metal.
import { costOf, sayCosts, uniqueForges } from "./forge";
import { UNIQUES } from "./forge-data";
import type { PriceOf } from "./runes";

export interface Remake {
  name: string;
  /** "" where an ore makes it out of nothing */
  base: string;
  to: string;
  /** in exalted */
  buy: number;
  metal: number;
  brings: number;
  /** profit next to what goes in */
  gain: number;
  needs: string;
  /** forms under one name, which sell for different prices */
  forms: number;
}
/** Each ore makes one unique at the anvil, and needs nothing else (poe2db.tw) */
export const ORES: Record<string, [name: string, base: string]> = {
  "Starlit Ore": ["Serle's Grit", "Kalguuran Forgehammer"],
  "Revered Starlit Ore": ["The Unleashed", "Revered Vestments"],
  "Venerable Starlit Ore": ["Eyes of the Runefather", "Venerable Defender"],
  "Veridical Starlit Ore": ["Eventide Petals", "Veridical Chain"],
  "Warding Starlit Ore": ["Duality", "Warding Quarterstaff"],
};
/** uniques sell one at a time and below the average ask, so little is not enough */
const LEAST = 0.25;
const LEAST_EX = 3;

export function remakes(
  priceOf: (name: string, base: string) => number | null,
  partOf: PriceOf,
): Remake[] {
  const seen = new Set<string>();
  const made = Object.entries(ORES).flatMap(([ore, [name, base]]): Remake[] => {
    const metal = partOf(ore);
    const brings = priceOf(name, base);
    if (!metal || !brings) return [];
    const gain = (brings - metal) / metal;
    if (gain < LEAST || brings - metal < LEAST_EX) return [];
    return [
      {
        name,
        base: "",
        to: base,
        buy: 0,
        metal,
        brings,
        gain,
        needs: ore,
        forms: 1,
      },
    ];
  });
  const again = UNIQUES.flatMap(([name, base, to]): Remake[] => {
    const key = `${name}/${base}/${to}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const forms = uniqueForges(name, base).filter((f) => f.base === to);
    const buy = priceOf(name, base);
    const brings = priceOf(name, to);
    const metal = costOf(forms[0], partOf);
    if (!buy || !brings || !metal) return [];
    const won = brings - buy - metal;
    const gain = won / (buy + metal);
    if (gain < LEAST || won < LEAST_EX) return [];
    const needs = sayCosts(forms[0]);
    return [
      { name, base, to, buy, metal, brings, gain, needs, forms: forms.length },
    ];
  });
  return [...made, ...again].sort(
    (a, b) => b.brings - b.buy - b.metal - (a.brings - a.buy - a.metal),
  );
}
