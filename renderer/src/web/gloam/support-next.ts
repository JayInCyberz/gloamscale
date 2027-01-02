// The next support for your main skill: what each does in one more socket, with the
// price of the gem it is cut from and of the orb that opens the socket.
import type { GloamConfig } from "./config";
import {
  pickSkill,
  skillsOf,
  supportsFor,
  supportsOf,
  toSwap,
  gemTried,
} from "./full-damage";
import { type Gain, pickOne } from "./gains";
import { SUPPORT_SPIRIT } from "./gem-data";
import { buyOf, MOST, ORB, textOf, worthHaving } from "./gems";
import { gemTier } from "./guide";
import { bareSkills } from "./my-supports";

export interface NextSupport {
  name: string;
  skill: string;
  group: number;
  /** the support it takes the place of */
  off?: string;
  /** and that one does something else, so it isn't a better one of the same */
  other?: boolean;
  /** what it is cut from, and the orb for its socket */
  buy: string;
  orb?: string;
  ex: number;
  gain: Gain;
  /** the build you follow has it there */
  guide: boolean;
}
/** tried in place of another one */
const FEW = 6;
/** a skill that waits for something is a choice of its own */
const ASKS = /only be used/;

export function nextSupport(
  cfg: GloamConfig,
  priceOf: (name: string) => number | null,
  budget: number,
): { best?: NextSupport; left: number } {
  const main = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  const skill = main?.gem;
  // what is on it has to be known first
  if (!main || !skill || main.once || bareSkills(cfg).includes(skill))
    return { left: 0 };
  const all = supportsFor(cfg, main);
  if (all === undefined) return { left: 1 };
  const own = new Map(main.supports.map((n) => [gemTier(n).family, n]));
  const { skillSets = [], skillPick = 0 } = cfg.guide ?? {};
  const wants =
    (skillSets[skillPick] ?? skillSets[0])?.skills.find((s) => s.name === skill)
      ?.supports ?? [];
  const missing = new Set(
    wants.map((n) => gemTier(n).family).filter((f) => !own.has(f)),
  );
  const n = main.supports.length;
  /** the sockets left belong to the supports of the build you follow */
  const taken = missing.size > 0 && n + missing.size >= MOST;
  /** of a lineage support you can have one in all your skills */
  const used = new Set(
    (cfg.character?.skills ?? []).flatMap((s) => s.supports),
  );
  // some of them cost no more than a rune; without a price none is offered
  const fits = worthHaving(all ?? []).filter(
    (s) =>
      !(s.lineage && used.has(s.name)) &&
      !SUPPORT_SPIRIT[s.name] &&
      !ASKS.test(textOf(s.name)),
  );
  const rows: NextSupport[] = [];
  let left = 0;
  const add = (name: string, more: number, off?: string) => {
    const buy = buyOf(name);
    const orb = off ? undefined : ORB[n];
    const gem = priceOf(buy);
    const socket = orb ? priceOf(orb) : 0;
    if (gem == null || socket == null || gem + socket > budget) return;
    const guide = missing.has(gemTier(name).family);
    const other = off != null && gemTier(off).family !== gemTier(name).family;
    const gain = { damage: more, survival: null, whole: true };
    rows.push({
      ...{ name, skill, group: main.group, off, other, buy, orb, guide, gain },
      ex: gem + socket,
    });
  };
  const fresh = fits.filter((s) => {
    const { family } = gemTier(s.name);
    return !own.has(family) && (!taken || missing.has(family));
  });
  if (n < MOST) for (const s of fresh) add(s.name, s.more);
  const swap = (name: string, off: string) => {
    const more = gemTried(cfg, main, { on: name, off });
    if (more === undefined) left++;
    else if (more) add(name, more, off);
  };
  // a higher tier of one you have
  for (const s of fits) {
    const old = own.get(gemTier(s.name).family);
    if (old && gemTier(old).tier < gemTier(s.name).tier) swap(s.name, old);
  }
  // all sockets full and no build to go by: the one that does the least makes room
  if (n >= MOST && !wants.length) {
    const least = toSwap(supportsOf(cfg, main));
    if (least) for (const s of fresh.slice(0, FEW)) swap(s.name, least.name);
  }
  if (left) return { left };
  return {
    best: pickOne(rows.sort((a, b) => b.gain.damage! - a.gain.damage!)),
    left,
  };
}
