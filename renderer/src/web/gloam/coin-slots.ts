import type { GloamConfig } from "./config";

/** the ascendancy point Prospero's Blade, which opens two slots for coins */
export const BLADE = 1053;
export const COIN_SLOTS = 2;

/** Slots for Prospero's Coins that are open and empty; 0 when nobody knows */
export function emptyCoins(cfg: GloamConfig): number {
  const { character: who, myTree } = cfg;
  if (who?.ascendancy !== "Assassin" || !who.coins) return 0;
  // one read in by itself doesn't say that the other slot is empty
  if (who.made != null) return 0;
  return myTree?.spec.nodes.includes(BLADE)
    ? Math.max(0, COIN_SLOTS - who.coins.length)
    : 0;
}
