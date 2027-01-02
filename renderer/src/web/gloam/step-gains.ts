// What each step of What to fix does for how long you live, with the steps above
// it done. Armour, evasion and shield of a new piece's base are left out on both
// sides, since nobody knows yet which base you will find.
import { type Me, survivalOf } from "./gains";
import type { Suggestion } from "./suggest";

/** 0.1 = it takes 10% more to kill you, by the id of the step */
export function stepSurvival(steps: Suggestion[], me: Me) {
  const found: Record<string, number> = {};
  let now = me;
  for (const s of steps) {
    if (!s.gains.length && !s.brings) continue;
    const res = Object.fromEntries(s.gains.map((g) => [g.el, g.to - g.from]));
    const more = survivalOf(now, { res, ...s.brings });
    if (more == null) return {};
    found[s.id] = more;
    const stats = { ...now.stats };
    if (stats.Life > 1) stats.Life += s.brings?.life ?? 0;
    stats.EnergyShield = (stats.EnergyShield ?? 0) + (s.brings?.es ?? 0);
    now = {
      ...now,
      ...(now.stats && { stats }),
      res: {
        ...now.res,
        ...Object.fromEntries(s.gains.map((g) => [g.el, g.to])),
      },
    };
  }
  return found;
}
