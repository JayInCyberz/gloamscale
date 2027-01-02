// The Verisium Anvil: a piece of armour keeps its mods and gets Runic Ward, and its
// base gives up some armour, evasion or energy shield for it, a low one nothing.
// Rules read on 2027-01-02 from conquestcapped.com (runeforging, 27 Dec 2026).
import type { GloamConfig, WornItem } from "./config";
import { FORGED } from "./forge-data";
import { both, type Gain } from "./gains";
import type { PriceOf } from "./runes";
import { weigher } from "./sacrifice";

export interface Forge {
  metal: "Verisium" | "Exceptional Verisium";
  amount: number;
  /** the base's own armour, evasion and energy shield, before its mods */
  now: number[];
  /** and then, with the Runic Ward last */
  then: number[];
  /** nothing but Ward changes */
  free: boolean;
}
export function forgeOf(base: string): Forge | null {
  const f = FORGED[base];
  if (!f) return null;
  const [amount, rare, now, then] = f;
  return {
    metal: rare ? "Exceptional Verisium" : "Verisium",
    amount,
    now,
    then,
    free: now.every((n, i) => n === then[i]),
  };
}
const SUMS =
  /^(Armour|Evasion Rating|Energy Shield|Runic Ward|Block [Cc]hance): .*\r?\n/gm;
/** The piece on its forged base. Its sums go: they are worked out anew. */
export const forgedText = (text: string, base: string) =>
  text
    .replace(SUMS, "")
    .split("\n")
    .map((l) => (l.trim() === base ? `Runeforged ${base}` : l))
    .join("\n");

/** undefined while it is worked out; null without a build code, or no number */
export function forgeGain(
  cfg: GloamConfig,
  w: WornItem,
  text: string,
  base: string,
): Gain | null | undefined {
  if (!cfg.character?.code) return null;
  const was = text.replace(SUMS, "");
  return weigher(cfg, w, was)(forgedText(text, base));
}

const NAMES = ["armour", "evasion", "energy shield"];
/** "armour 570 to 248" */
export const sayTrade = (f: Forge) =>
  NAMES.flatMap((n, i) =>
    f.now[i] === f.then[i] ? [] : [`${n} ${f.now[i]} to ${f.then[i]}`],
  ).join(", ");

export interface ForgeTry {
  slot: string;
  forge: Forge;
  ex: number;
  gain: Gain;
  text: string;
}
/** What you wear and would forge, the most survival first */
export function rankForge(
  cfg: GloamConfig,
  texts: Record<string, string>,
  priceOf: PriceOf,
  budget: number,
): { rows: ForgeTry[]; left: number } {
  let left = 0;
  const rows = cfg.worn.flatMap((w): ForgeTry[] => {
    const text = texts[w.slot];
    const forge = w.base ? forgeOf(w.base) : null;
    const ex = forge && (priceOf(forge.metal) ?? 0) * forge.amount;
    if (!text || w.rarity !== "Rare" || w.corrupted || !ex || ex > budget)
      return [];
    const gain = forgeGain(cfg, w, text, w.base!);
    if (gain === undefined) left += 1;
    return gain && both(gain) >= 0.01
      ? [
          {
            slot: w.slot,
            forge: forge!,
            ex,
            gain,
            text: forgedText(text, w.base!),
          },
        ]
      : [];
  });
  return { rows: rows.sort((a, b) => both(b.gain) - both(a.gain)), left };
}
