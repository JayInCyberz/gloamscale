// Priorities from the damage engine: what one good roll of each stat does for the
// whole build, for damage and for staying alive.
import { type GloamConfig, RES_KEY } from "./build";
import { ELEMENTS } from "./config";
import { both, type Gain } from "./gains";
import { linesGain } from "./line-gains";
import { styleOf } from "./style";

/** A good roll of each, on the gear that has it. What isn't here has no number
 * or, like % physical, counts only on the weapon it is on. */
const ROLL: Record<string, string> = {
  coldRes: "+40% to Cold Resistance",
  chaosRes: "+22% to Chaos Resistance",
  lightRes: "+40% to Lightning Resistance",
  fireRes: "+40% to Fire Resistance",
  meleeLevel: "+2 to Level of all Melee Skills",
  projLevel: "+2 to Level of all Projectile Skills",
  skillLevel: "+2 to Level of all Spell Skills",
  minionLevel: "+2 to Level of all Minion Skills",
  flatPhys: "Adds 8 to 14 Physical Damage to Attacks",
  flatLight: "Adds 1 to 40 Lightning Damage to Attacks",
  flatFire: "Adds 14 to 22 Fire Damage to Attacks",
  flatCold: "Adds 12 to 20 Cold Damage to Attacks",
  attackSpeed: "12% increased Attack Speed",
  critDamage: "35% increased Critical Damage Bonus",
  critChance: "35% increased Critical Hit Chance",
  darkness: "+8 to Maximum Darkness",
  life: "+100 to maximum Life",
  es: "+50 to maximum Energy Shield",
  evasion: "+200 to Evasion Rating",
  armourStat: "+200 to Armour",
  accuracy: "+300 to Accuracy Rating",
  spellDmg: "60% increased Spell Damage",
  castSpeed: "20% increased Cast Speed",
  attackEle: "40% increased Elemental Damage with Attacks",
  extraDmg: "Gain 15% of Damage as Extra Cold Damage",
  minionDmg: "Minions deal 40% increased Damage",
};

export interface BuildWeights {
  weights: Record<string, number>;
  /** what the roll does, by stat */
  gains: Record<string, Gain>;
  /** still being tried */
  left: number;
}
export function buildWeights(cfg: GloamConfig): BuildWeights {
  const hard = styleOf(cfg).hard;
  const gains: Record<string, Gain> = {};
  let left = 0;
  for (const [key, line] of Object.entries(ROLL)) {
    const gain = linesGain(cfg, [line]);
    if (gain) gains[key] = gain;
    else left++;
  }
  // one death ends a hardcore character, so staying alive counts double
  const worth = (g: Gain) => both(g) + (hard ? (g.survival ?? 0) : 0);
  // the best of the second kind is a 5 as well: one kind far ahead would flatten
  // the rest. On a weak weapon all four flat damages are that far ahead.
  const best: Record<string, number> = {};
  for (const [key, g] of Object.entries(gains)) {
    const kind = /^flat/.test(key) ? "flat" : /Res$/.test(key) ? "res" : key;
    best[kind] = Math.max(best[kind] ?? 0, worth(g));
  }
  const top = Object.values(best).sort((a, b) => b - a)[1];
  const weights = { ...cfg.weights };
  if (left || !(top > 0)) return { weights, gains, left };
  for (const [key, g] of Object.entries(gains)) {
    weights[key] = Math.max(0, Math.min(5, Math.round((5 * worth(g)) / top)));
  }
  for (const el of ELEMENTS) {
    // at the cap one more roll adds nothing, but a piece without it would cost a
    // lot. What is past the cap is left out wherever these are used.
    const key = RES_KEY[el];
    weights[key] = Math.max(weights[key], cfg.weights[key] ?? 0);
  }
  return { weights, gains, left };
}
