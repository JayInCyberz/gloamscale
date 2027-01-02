// A Masterwork Rune lifts a rune that is in a piece already by one size: Lesser,
// plain, Greater, Perfect. A Perfect one costs several times as much ready made.
// Read on 2027-01-02: allthings.how (29 Dec 2026) and rankedboost.com (1 Jan 2027).
import { ITEM_BY_REF } from "@/assets/data";
import type { PriceOf } from "./runes";

export const MASTER = "Masterwork Rune";
const SIZES = ["Lesser ", "", "Greater ", "Perfect "];
const TIERED = /^(Lesser |Greater |Perfect )?(\w+ Rune)$/;
const at = (rune: string) => {
  const m = TIERED.exec(rune);
  return m && rune !== MASTER
    ? { size: SIZES.indexOf(m[1] ?? ""), kind: m[2] }
    : null;
};
const isRune = (name: string) => Boolean(ITEM_BY_REF("ITEM", name)?.length);

/** What one makes of it; null for the biggest and for runes that have no sizes */
export function lifted(rune: string): string | null {
  const is = at(rune);
  const next = is && SIZES[is.size + 1];
  const name = next != null ? next + is!.kind : null;
  return name && isRune(name) ? name : null;
}
export interface RuneWay {
  ex: number;
  /** what to buy for it, where that is not just the rune */
  buy?: string[];
}
/** The cheapest way to a rune: ready made, or a smaller one and Masterwork Runes */
export function wayTo(rune: string, priceOf: PriceOf): RuneWay | null {
  const ready = priceOf(rune);
  let best: RuneWay | null = ready == null ? null : { ex: ready };
  const is = at(rune);
  const one = is && is.size > 0 ? priceOf(MASTER) : null;
  if (!is || !one) return best;
  for (let size = is.size - 1; size >= 0; size--) {
    const from = SIZES[size] + is.kind;
    const ex = isRune(from) ? priceOf(from) : null;
    const n = is.size - size;
    if (ex == null || (best && ex + n * one >= best.ex)) continue;
    best = {
      ex: ex + n * one,
      buy: [from, n > 1 ? `${n} × ${MASTER}` : MASTER],
    };
  }
  return best;
}
