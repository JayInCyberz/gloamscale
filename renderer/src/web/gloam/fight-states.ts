// What is usually so when you fight: an enemy that is shocked, charges you keep up.
// The damage engine counts none of it until someone says so, which makes passives
// and mods that hang on it look worth nothing.
import { bringsAbout, type OwnLines } from "./brought-lines";
import type { GloamConfig } from "./config";
import { pickSkill, skillsOf, stateAdds } from "./full-damage";
import type { Gain } from "./gains";
import type { EngineSkill } from "@ipc/engine";
import type { WhyData } from "./why-data";

export interface FightState {
  /** Path of Building's name for it */
  id: string;
  says: string;
}
const s = (id: string, says: string): FightState => ({ id, says });
export const ENEMY_IS: FightState[] = [
  s("conditionEnemyShocked", "Shocked"),
  s("conditionEnemyChilled", "Chilled"),
  s("conditionEnemyFrozen", "Frozen"),
  s("conditionEnemyElectrocuted", "Electrocuted"),
  s("conditionEnemyIgnited", "Ignited"),
  s("conditionEnemyBleeding", "Bleeding"),
  s("conditionEnemyPoisoned", "Poisoned"),
  s("conditionEnemyBlinded", "Blinded"),
  s("conditionEnemyCursed", "Cursed"),
  s("conditionEnemyIntimidated", "Intimidated"),
  s("conditionEnemyCriticalWeakness", "Critically Weak, all 10 stacks"),
  s("conditionEnemyArmourBroken", "without armour, fully broken"),
  s("conditionEnemyMaimed", "Maimed"),
  s("conditionEnemyHindered", "Hindered"),
  s("conditionEnemyPinned", "Pinned"),
  s("conditionEnemyHeavyStunned", "Heavy Stunned"),
  s("conditionEnemyLowLife", "on low life"),
  s("conditionEnemyMoving", "moving"),
];
export const YOU_HAVE: FightState[] = [
  s("usePowerCharges", "all your Power Charges"),
  s("useFrenzyCharges", "all your Frenzy Charges"),
  s("useEnduranceCharges", "all your Endurance Charges"),
  s("buffOnslaught", "Onslaught"),
  s("conditionKilledRecently", "killed something in the last 4 seconds"),
  s("conditionCritRecently", "dealt a critical hit in the last 4 seconds"),
  s("conditionFrozenEnemyRecently", "frozen an enemy in the last 4 seconds"),
  s("conditionShockedEnemyRecently", "shocked an enemy in the last 4 seconds"),
  s("conditionUsedWarcryRecently", "used a warcry in the last 4 seconds"),
  s("conditionBeenHitRecently", "been hit in the last 4 seconds"),
  s("conditionBlockedRecently", "blocked in the last 4 seconds"),
  s("conditionDodgeRolledRecently", "dodge rolled in the last 4 seconds"),
  s("conditionUsingFlask", "a flask running"),
  s("conditionLeechingLife", "life leech running"),
  s("conditionSurrounded", "five enemies or more around you"),
  s("conditionFullLife", "full life"),
  s("conditionFullEnergyShield", "full energy shield"),
  s("conditionLowLife", "35% of your life or less"),
];

/** under this it isn't worth a tick */
const TELLS = 0.003;
export interface StateRow extends FightState {
  on: boolean;
  /** what it adds, or what it adds already */
  gain: Gain;
}
/** Those that change something for your skill, the most first; undefined while
 * they are tried. What is ticked stays, whatever it does. */
export function statesFor(
  cfg: GloamConfig,
  all: FightState[],
): StateRow[] | undefined {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return undefined;
  // a build can come with some of them ticked
  const ticked = skillsOf(cfg)?.states ?? cfg.play?.states ?? [];
  // all of them are asked before any is waited for
  const tried = all.map((x) => ({
    ...x,
    on: ticked.includes(x.id),
    damage: stateAdds(cfg, skill, x.id),
    survival: stateAdds(cfg, skill, x.id, "statesGuard"),
  }));
  if (tried.some((x) => x.damage === undefined || x.survival === undefined))
    return undefined;
  const way = (n: number | null | undefined, on: boolean) =>
    on ? 1 / (1 + Math.max(-0.99, n ?? 0)) - 1 : (n ?? 0);
  const size = (x: StateRow) =>
    Math.max(Math.abs(x.gain.damage ?? 0), Math.abs(x.gain.survival ?? 0));
  return tried
    .map((x) => ({
      id: x.id,
      says: x.says,
      on: x.on,
      gain: {
        damage: way(x.damage, x.on),
        survival: way(x.survival, x.on),
        whole: true,
      },
    }))
    .filter((x) => x.on || size(x) >= TELLS)
    .sort((a, b) => size(b) - size(a));
}

/** What you said about them after a press; "!" in front is no, though the build that
 * was loaded says yes */
export function turned(said: string[], id: string, on: boolean): string[] {
  const rest = said.filter((x) => x !== id && x !== `!${id}`);
  if (on) return said.includes(id) ? rest : [...rest, `!${id}`];
  return said.includes(`!${id}`) ? rest : [...rest, id];
}

/** the word why.json has for it, and the damage that does it by itself */
const BY: Record<string, [word: string, type?: string]> = {
  conditionEnemyShocked: ["Shock", "Lightning"],
  conditionShockedEnemyRecently: ["Shock", "Lightning"],
  conditionEnemyChilled: ["Chill", "Cold"],
  conditionEnemyFrozen: ["Freeze", "Cold"],
  conditionFrozenEnemyRecently: ["Freeze", "Cold"],
  conditionEnemyElectrocuted: ["Electrocute"],
  conditionEnemyIgnited: ["Ignite", "Fire"],
  conditionEnemyBleeding: ["Bleeding"],
  conditionEnemyPoisoned: ["Poison"],
  conditionEnemyBlinded: ["Blind"],
  conditionEnemyCursed: ["Curse"],
  conditionEnemyIntimidated: ["Intimidate"],
  conditionEnemyCriticalWeakness: ["Critical Weakness"],
  conditionEnemyArmourBroken: ["Broken Armour"],
  conditionEnemyMaimed: ["Maim"],
  conditionEnemyHindered: ["Hinder"],
  conditionEnemyPinned: ["Pin"],
  conditionEnemyHeavyStunned: ["Heavy Stun"],
  usePowerCharges: ["Power Charge"],
  useFrenzyCharges: ["Frenzy Charge"],
  useEnduranceCharges: ["Endurance Charge"],
  buffOnslaught: ["Onslaught"],
};
/** of a skill's damage, before its type is called "yours" */
const SHARE = 0.1;
/** a support that only does more with it once something else brought it about */
const AFTER =
  /it inflicts to (?:be|last)|making its \w+ more effective|inflict more potent|inflicted Ignites to deal more|targets affected by|making you harder|^(?!.*to (?:powerfully )?Break Armour).*fully break/i;
/** What of your own build can bring it about: gems, passives and uniques by name, or
 * the damage of the skill the app goes by. Empty when nothing known does. */
export function broughtBy(
  id: string,
  cfg: GloamConfig,
  data: WhyData,
  skill: EngineSkill | null,
  own: OwnLines[] = [],
): string[] {
  const [word, type] = BY[id] ?? [];
  if (!word) return [];
  const gems = (cfg.character?.skills ?? []).flatMap((x) => [
    x.name,
    ...x.supports,
  ]);
  const from = [...new Set(gems)].filter(
    (n) =>
      (data.links[n]?.[0].includes(word) || data.brings?.[n]?.includes(word)) &&
      !AFTER.test(data.supports?.[n]?.[0] ?? ""),
  );
  const types = skill?.types ?? {};
  const all = Object.values(types).reduce((a, b) => a + b, 0);
  if (type && all > 0 && (types[type] ?? 0) / all >= SHARE)
    from.unshift(`your ${type.toLowerCase()} damage`);
  const lines = own.filter((x) => x.lines.some((l) => bringsAbout(word, l)));
  return [...new Set([...from, ...lines.map((x) => x.name)])];
}
