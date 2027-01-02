// Which buffs to leave out when together they ask for more Spirit than you have:
// each, and each support that takes Spirit, is switched off on your build, and the
// ways that free enough are compared.
import type { GloamConfig } from "./config";
import { fairWeapon } from "./fair-weapon";
import { BLADE } from "./coin-slots";
import {
  addsOf,
  pickSkill,
  skillsOf,
  vitalsOf,
  withoutBuffs,
} from "./full-damage";
import type { Gain } from "./gains";
import { SUPPORT_SPIRIT } from "./gem-data";
import { SEEN } from "./line-gains";
import { lowLife } from "./low-life";
import { bareSkills, guideSupports } from "./my-supports";
import { SPIRIT_GEMS } from "./spirit-gems";
import { SKILL_ROWS, SUPPORT_ROWS } from "./skill-data";
import type { Adds, SpiritTip } from "./suggest";

export interface Held {
  name: string;
  /** the buff it supports, "" for a buff itself */
  on: string;
  /** Spirit it takes, for a buff with its supports */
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
  /** buffs whose supports nobody named: the guide's are counted */
  guessed: string[];
}
export const nameHeld = (h: Held) => (h.on ? `${h.name} on ${h.on}` : h.name);
const loss = (h: Held) =>
  [h.gain.damage ?? 0, h.gain.survival ?? 0].reduce(
    (sum, n) => sum + (Math.abs(n) > SEEN ? -n : 0),
    0,
  );

/** Every way to free that much with nothing off that could stay on: first what
 * costs the least by the numbers, then supports before buffs, then the fewest */
export function waysToFree(rows: Held[], over: number): Held[][] {
  const list = rows.filter((r) => r.spirit > 0).slice(0, 12);
  const sum = (way: Held[]) => way.reduce((n, r) => n + r.spirit, 0);
  const cost = (way: Held[]) => way.reduce((n, r) => n + loss(r), 0);
  const buffs = (way: Held[]) => way.filter((r) => !r.on).length;
  const ways: Held[][] = [];
  for (let bits = 1; bits < 1 << list.length; bits++) {
    const way = list.filter((_, i) => bits & (1 << i));
    const free = sum(way);
    if (free < over || way.some((r) => free - r.spirit >= over)) continue;
    // a support goes with its buff
    if (way.some((r) => r.on && way.some((b) => !b.on && b.name === r.on)))
      continue;
    ways.push(way);
  }
  return ways.sort(
    (a, b) =>
      cost(a) - cost(b) ||
      buffs(a) - buffs(b) ||
      a.length - b.length ||
      sum(a) - sum(b),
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
  const guessed = new Set<string>();
  const add = (name: string, on: string, text = "") => {
    const got = withoutBuffs(cfg, skill, [on ? `${on}/${name}` : name]);
    if (got === undefined) left++;
    if (!got || got.spirit < 1) return false;
    const gain = { damage: got.more, survival: got.tougher, whole: true };
    rows.push({ name, on, spirit: Math.round(got.spirit), gain, text });
    return true;
  };
  const bare = bareSkills(cfg);
  const mine = new Map(
    (cfg.character?.skills ?? [])
      .filter((s) => SPIRIT_GEMS.has(s.name))
      .map((s) => [s.name, s.supports]),
  );
  for (const [name, own] of mine) {
    add(name, "", SKILL_ROWS[name]?.[3]);
    const lent = bare.includes(name);
    for (const s of lent ? guideSupports(cfg, name) : own) {
      if (!SUPPORT_SPIRIT[s]) continue;
      const says = SUPPORT_ROWS.find(([n]) => n === s)?.[1];
      const on = add(s, name, `${says ?? ""} ${lowLife(cfg, s)}`.trim());
      if (on && lent) guessed.add(name);
    }
  }
  // each buff with its supports under it, the one that takes most first
  const whole = (h: Held) =>
    rows.find((r) => !r.on && r.name === (h.on || h.name))?.spirit ?? 0;
  rows.sort(
    (a, b) =>
      whole(b) - whole(a) ||
      (a.on || a.name).localeCompare(b.on || b.name) ||
      Number(Boolean(a.on)) - Number(Boolean(b.on)),
  );
  return {
    spirit: Math.round(opened.stats.spirit),
    over,
    rows,
    ways: left ? [] : waysToFree(rows, over),
    left,
    guessed: [...guessed],
  };
}

const SAVES = "increased Reservation Efficiency of Skills";
const MORE = "increased Spirit";
/** how far these roll on a Prospero's Coin, since patch 1.0.1 */
const COIN = { saves: [30, 40], more: [12, 15] } as const;
const OPENS = "Prospero's Blade in your ascendancy opens the slots.";
/** The Prospero's Coins that would keep them all on; null when that isn't enough,
 * can't be worn or isn't worked out yet */
export function coinWay(
  cfg: GloamConfig,
  fit: BuffFit,
): { title: string; why: string } | null {
  const nodes = [
    cfg.myTree?.spec.nodes,
    cfg.targetTree?.specs[cfg.targetTree.pick]?.nodes,
  ];
  if (
    cfg.character?.ascendancy !== "Assassin" ||
    !nodes.some((n) => n?.includes(BLADE))
  )
    return null;
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  const fits = (...lines: string[]) =>
    skill &&
    (vitalsOf(cfg, skill, { line: lines.join("\n") })?.spiritLeft ?? -1) >= 0;
  const [low, high] = COIN.saves;
  const need = Math.max(
    low,
    Math.ceil((100 * (fit.spirit + fit.over)) / fit.spirit - 100),
  );
  const one = [need, need + 1].find((n) => n <= high && fits(`${n}% ${SAVES}`));
  const two =
    one !== low && fits(`${low}% ${SAVES}`, `${COIN.more[0]}% ${MORE}`);
  const pair = `one with ${SAVES} and one with ${MORE}, at any roll`;
  if (one)
    return {
      title: `A Prospero's Coin that has ${one > low ? `${one}% or more ` : ""}${SAVES}`,
      why: `It rolls ${low}% to ${high}%.${two ? ` Two coins do it too: ${pair}.` : ""} ${OPENS}`,
    };
  return two ? { title: `Two Prospero's Coins: ${pair}`, why: OPENS } : null;
}

/** A character made from your gear takes its Spirit off the panel; until that is
 * read in, it is a guess */
export const spiritUnread = (cfg: GloamConfig) =>
  cfg.character?.made != null && cfg.panelStats?.Spirit == null;

/** The best way as a step for What to fix, once nothing in it is a guess */
function spiritTip(cfg: GloamConfig): SpiritTip | undefined {
  const fit = spiritUnread(cfg) ? null : buffFit(cfg);
  const way = fit?.ways[0];
  if (!fit || !way || fit.guessed.length) return undefined;
  return {
    over: fit.over,
    spirit: fit.spirit,
    out: way.map(nameHeld),
    supports: way.every((h) => h.on),
    // two tiers of a support say the same
    says: [...new Map(way.map((h) => [h.text, h])).values()]
      .map((h) => `${h.name}: ${h.text}`)
      .join(" "),
  };
}
/** What the engine adds to the steps of What to fix */
export const helpOf = (cfg: GloamConfig): Adds => ({
  ...addsOf(cfg),
  weapon: (slot, beside) => fairWeapon(cfg, slot, beside),
  spirit: spiritTip(cfg),
});
