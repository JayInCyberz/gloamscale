// Another base under the mods you have: which one a new weapon or armour piece should
// be, by your whole build and not by the numbers on the base alone.
import type { GloamConfig } from "./config";
import { baseAdds } from "./full-damage";
import type { Gain } from "./gains";

/** Can yours be put on another base? A unique can't, and an empty slot has no mods. */
export const canRebase = (cfg: GloamConfig, slot: string) => {
  const worn = cfg.worn.find((w) => w.slot === slot);
  return !!cfg.character?.code && !!worn?.base && worn.rarity !== "Unique";
};

/** What each base does with your mods on it, against the one you have; undefined
 * while they are tried, and null when they can't be */
export function rankBases(
  cfg: GloamConfig,
  slot: string,
  names: string[],
): Record<string, Gain> | null | undefined {
  if (!names.length || !canRebase(cfg, slot)) return null;
  let left = 0;
  const out: Record<string, Gain> = {};
  for (const name of names) {
    const swap = { slot, name };
    const damage = baseAdds(cfg, swap);
    const survival = baseAdds(cfg, swap, "rebaseGuard");
    if (damage === undefined || survival === undefined) left++;
    else if (damage !== null && survival !== null)
      out[name] = { damage, survival, whole: true };
  }
  return left ? undefined : out;
}

/** what the numbers can't say, in words from the game's own texts */
const SAYS: Array<[RegExp, string]> = [
  [
    /Lunaris Boosted/,
    "all physical damage of your ambushing strikes turns to cold, and each of them counts as Empowered, which a support such as Rakiata's Flow asks for. Impale stores physical damage only",
  ],
  [
    /Break .*Armour/,
    "an enemy whose armour is fully broken takes 25% increased physical damage from hits",
  ],
  [/Lucky/, "the damage is rolled twice and the better roll counts"],
  [
    /Electrified/,
    "an Impale does lightning damage when it is pulled out, with an explosion and a beam on top",
  ],
  [/Corrupted Blood/, "the enemy loses extra life from what you do to it"],
  [/additional Impale/, "more stored damage comes out with each hit"],
];
/** the engine counts these for attacks that ambush, so with Eclipse */
const FOR_AMBUSH = /Lunaris Boosted|Lucky|Corrupted Blood/;
export const isCounted = (lines: string[], ambush?: boolean) =>
  Boolean(ambush) && lines.some((l) => FOR_AMBUSH.test(l));
export const sayBuiltIn = (lines: string[]) =>
  SAYS.find(([re]) => lines.some((l) => re.test(l)))?.[1] ?? "";
