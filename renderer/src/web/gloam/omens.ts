// Omens you check: the two or three worth carrying, and the dear ones that only
// pay on a piece worth far more than they are. What they do on your own pieces
// is in OrbFit.vue.
import { saysOf } from "./says";
import { playOf } from "./style";
import type { GloamConfig } from "./config";
import { DEATH } from "./xp";

const ON = "Set to active in your inventory, it";
const CARRY: Record<string, string> = {
  [DEATH.omen]: `${ON} saves most of the experience of one death: in areas of level ${DEATH.from} and up you lose 2.5% of a level instead of 10%. Right after a level-up there is nothing to lose yet, so carry one further into a level, or for a boss.`,
  "Omen of Resurgence": `${ON} fills your life, mana and energy shield once, the moment you drop to low life (35%). Good to have on for a boss. One hit for more than all you have still kills you.`,
  "Omen of Refreshment": `${ON} fills your flasks and charms once, the moment you drop to low life (35%). Good to have on for a boss.`,
};
const CRAFT =
  /^Omen of (?:(?:Sinistral|Dextral) (?:Erasure|Annulment|Exaltation|Coronation|Alchemy|Crystallisation|Necromancy)|Whittling|Light|Chance|Sanctification|Greater Annulment)$/;
const TWO = "Omen of Greater Exaltation";

/** An omen that costs more than you would pay for a whole upgrade */
export const tooDear = (cfg: GloamConfig, ex: number | null) =>
  ex != null && ex > cfg.budgetEx && !playOf(cfg).ssf;

/** they are money themselves */
const MONEY = /^(Divine|Chaos|Exalted) Orb$/;
/** these are tried on what you wear right below, with what they do */
const SHOWN =
  /^Augments a Rare|guaranteed modifier|^Desecrates|(Forge|Blood)mark in place|^Transforms a random/;
/** A currency, key or fragment the app has no better advice for: what the game
 * says it does, and whether to use it at your budget. */
export function sayThing(
  name: string,
  cfg: GloamConfig,
  ex: number | null,
  fmt: (ex: number) => string,
): string {
  const says = saysOf(name);
  const does = SHOWN.test(says) && !/Jewel|Waystone/.test(says) ? "" : says;
  if (!says || MONEY.test(name) || !tooDear(cfg, ex)) return does;
  return `${does} At ${fmt(ex!)} each it is over your budget for a whole upgrade, ${fmt(cfg.budgetEx)}: one to sell, not to use.`.trim();
}

export function sayOmen(
  name: string,
  cfg: GloamConfig,
  ex: number | null,
  fmt: (ex: number) => string,
): string {
  if (CARRY[name]) return CARRY[name];
  if (name === TWO)
    return "With it one Exalted Orb adds two mods. Two plain Exalted Orbs, one after the other, do the same, so it only saves you an orb: use it with a Perfect one.";
  return CRAFT.test(name) && tooDear(cfg, ex)
    ? `It is used up by one craft and pays only on a piece worth several times as much. At ${fmt(ex!)} it is over your budget for a whole upgrade, ${fmt(cfg.budgetEx)}: one to sell, not to use.`
    : "";
}
