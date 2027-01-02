// Which buffs to leave out when together they ask for more Spirit than you have:
// each is switched off on your build, and the ways that free enough are compared.
import type { GloamConfig } from "./config";
import { pickSkill, skillsOf, withoutBuffs } from "./full-damage";
import type { Gain } from "./gains";
import { SEEN } from "./line-gains";
import { SPIRIT_GEMS } from "./spirit-gems";
import { SKILL_ROWS } from "./skill-data";

export interface Held {
  name: string;
  /** Spirit it takes, its supports included */
  spirit: number;
  /** what switching it off does */
  gain: Gain;
  text: string;
}
export interface BuffFit {
  spirit: number;
  over: number;
  rows: Held[];
  /** the ways to fit, the one that costs least first */
  ways: Held[][];
  /** how many are still being tried */
  left: number;
}
const loss = (h: Held) =>
  [h.gain.damage ?? 0, h.gain.survival ?? 0].reduce(
    (sum, n) => sum + (Math.abs(n) > SEEN ? -n : 0),
    0,
  );

/** Every way to free that much with no buff off that could stay on: first what
 * costs the least by the numbers, then the fewest buffs, then the least Spirit */
export function waysToFree(rows: Held[], over: number): Held[][] {
  const list = rows.filter((r) => r.spirit > 0).slice(0, 12);
  const sum = (way: Held[]) => way.reduce((n, r) => n + r.spirit, 0);
  const ways: Held[][] = [];
  for (let bits = 1; bits < 1 << list.length; bits++) {
    const way = list.filter((_, i) => bits & (1 << i));
    const free = sum(way);
    if (free < over || way.some((r) => free - r.spirit >= over)) continue;
    ways.push(way);
  }
  const cost = (way: Held[]) => way.reduce((n, r) => n + loss(r), 0);
  return ways.sort(
    (a, b) => cost(a) - cost(b) || a.length - b.length || sum(a) - sum(b),
  );
}

/** null while everything fits, or nothing is known yet */
export function buffFit(cfg: GloamConfig): BuffFit | null {
  const opened = skillsOf(cfg);
  const skill = pickSkill(opened?.skills ?? [], cfg);
  if (!opened || !skill) return null;
  const over = Math.ceil(-opened.stats.spiritLeft);
  if (!(over >= 1)) return null;
  let left = 0;
  const rows: Held[] = [];
  const names = new Set((cfg.character?.skills ?? []).map((s) => s.name));
  for (const name of names) {
    if (!SPIRIT_GEMS.has(name)) continue;
    const got = withoutBuffs(cfg, skill, [name]);
    if (got === undefined) left++;
    if (!got || got.spirit < 1) continue;
    rows.push({
      name,
      spirit: Math.round(got.spirit),
      gain: { damage: got.more, survival: got.tougher, whole: true },
      text: SKILL_ROWS[name]?.[3] ?? "",
    });
  }
  rows.sort((a, b) => b.spirit - a.spirit || a.name.localeCompare(b.name));
  return {
    spirit: Math.round(opened.stats.spirit),
    over,
    rows,
    ways: left ? [] : waysToFree(rows, over),
    left,
  };
}
