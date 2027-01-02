// The supports on your skills, when no build code says them: you name them, or
// take over those of the build you follow.
import type { GloamConfig, SkillInfo } from "./config";
import { gemTier } from "./guide";
import { SUPPORT_ROWS } from "./skill-data";
import { factsOf } from "./style";

/** a skill gem never has more support sockets */
export const MOST_SUPPORTS = 5;
export const SUPPORT_NAMES = SUPPORT_ROWS.map(([name]) => name);

/** Puts a support on a skill; a higher tier takes the place of a lower one.
 * null when it is there already or every socket is taken. */
export function putSupport(
  skills: SkillInfo[],
  skill: string,
  support: string,
): SkillInfo[] | null {
  const on = skills.find((s) => s.name === skill);
  if (!on || on.supports.includes(support)) return null;
  const { family } = gemTier(support);
  const at = on.supports.findIndex((n) => gemTier(n).family === family);
  if (at < 0 && on.supports.length >= MOST_SUPPORTS) return null;
  const supports =
    at < 0 ? [...on.supports, support] : on.supports.with(at, support);
  return skills.map((s) => (s === on ? { ...s, supports } : s));
}

/** What the build you follow has on this skill, to take over in one press */
export function guideSupports(cfg: GloamConfig, skill: string): string[] {
  const { guide } = cfg;
  if (!guide) return [];
  const sets = [
    guide.skillSets[guide.skillPick],
    ...[...guide.skillSets].reverse(),
  ];
  const on = sets
    .flatMap((s) => s?.skills ?? [])
    .find((s) => s.name === skill && s.supports.length);
  return on?.supports.slice(0, MOST_SUPPORTS) ?? [];
}

/** The skills of the build you follow that you haven't named; their level isn't
 * known to be yours */
export function guideSkills(cfg: GloamConfig): SkillInfo[] {
  const { guide } = cfg;
  const set = guide?.skillSets[guide.skillPick] ?? guide?.skillSets[0];
  const mine = new Set(cfg.readSkills?.map((s) => s.name));
  return [...new Set(set?.skills.map((s) => s.name))]
    .filter((name) => !mine.has(name) && factsOf(name))
    .map((name) => ({
      name,
      level: 0,
      quality: 0,
      supports: guideSupports(cfg, name),
      sets: [],
    }));
}

/** Skills of a made character whose supports nobody said */
export const bareSkills = (cfg: GloamConfig): string[] =>
  cfg.character && cfg.character.made == null
    ? []
    : (cfg.character?.skills ?? cfg.readSkills ?? [])
        .filter((s) => !s.supports.length)
        .map((s) => s.name)
        // the guide goes without as well, so there is nothing to ask about
        .filter(
          (name) => !inGuide(cfg, name) || guideSupports(cfg, name).length,
        );
const inGuide = (cfg: GloamConfig, name: string) =>
  cfg.guide?.skillSets.some((set) => set.skills.some((s) => s.name === name));
