// Uniques bought plain and sold remade at the Verisium Anvil: where the average
// price of the remade one is clearly above the plain one, its Crest and the metal.
import { costOf, sayCosts, uniqueForges } from "./forge";
import { UNIQUES } from "./forge-data";
import type { PriceOf } from "./runes";

export interface Remake {
  name: string;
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
/** uniques sell one at a time and below the average ask, so little is not enough */
const LEAST = 0.25;
const LEAST_EX = 3;

export function remakes(
  priceOf: (name: string, base: string) => number | null,
  partOf: PriceOf,
): Remake[] {
  const seen = new Set<string>();
  return UNIQUES.flatMap(([name, base, to]): Remake[] => {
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
  }).sort((a, b) => b.brings - b.buy - b.metal - (a.brings - a.buy - a.metal));
}
