// A passive point on your amulet: three Liquid Emotions in the right order put one
// there, without the way to it on the tree. Each is tried on your whole build.
import { shallowRef } from "vue";
import type { GloamConfig } from "./config";
import { instilAdds, pickSkill, runesIn, skillsOf } from "./full-damage";
import { both, type Gain } from "./gains";
import { feeds } from "./prospero";
import type { PriceOf } from "./runes";

export interface Anoint {
  id: number;
  name: string;
  /** in the order they go in */
  liquids: string[];
  stats: string[];
}
export const anoints = shallowRef<Anoint[]>([]);
export interface AnointData {
  liquids: string[];
  rows: Array<[number, string, number[], string[]]>;
}
export const setAnoints = ({ liquids, rows }: AnointData) => {
  anoints.value = rows.map(([id, name, three, stats]) => ({
    id,
    name,
    liquids: three.map((n) => liquids[n]),
    stats,
  }));
};
let loading: Promise<void> | null = null;
export function loadAnoints(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/anoints.json`)
    .then((r) => r.json())
    .then(setAnoints)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export interface AnointRow extends Anoint {
  /** all three; null when one of them has no price */
  ex: number | null;
  gain: Gain;
}
export interface AnointRank {
  rows: AnointRow[];
  /** no number shows these, but a skill of yours runs on them */
  blind: Array<Anoint & { ex: number | null; why: string }>;
  /** the points on your amulet now, and what they are worth */
  now: { names: string[]; gain: Gain | null } | null;
  left: number;
}
const LEAST = 0.005;

/** `most`: what the three may cost; null: whatever they cost */
export function rankAnoints(
  cfg: GloamConfig,
  priceOf: PriceOf,
  most: number | null,
  /** just the points that take this one */
  liquid?: string,
): AnointRank {
  const none: AnointRank = { rows: [], blind: [], now: null, left: 1 };
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill || !anoints.value.length) return none;
  const names = runesIn(cfg, skill, "Amulet");
  if (names === undefined) return none;
  let left = 0;
  const gainOf = (name: string): Gain | null => {
    const damage = instilAdds(cfg, skill, name);
    const survival = instilAdds(cfg, skill, name, "instilGuard");
    if (damage === undefined || survival === undefined) left++;
    return damage == null || survival == null
      ? null
      : { damage, survival, whole: true };
  };
  const costs = new Map(
    [...new Set(anoints.value.flatMap((a) => a.liquids))].map((l) => [
      l,
      priceOf(l),
    ]),
  );
  const mine = new Set(cfg.myTree?.spec.nodes ?? []);
  const can = anoints.value.flatMap((a) => {
    if (mine.has(a.id) || names?.includes(a.name)) return [];
    if (liquid && !a.liquids.includes(liquid)) return [];
    const each = a.liquids.map((l) => costs.get(l) ?? null);
    const ex = each.includes(null)
      ? null
      : each.reduce<number>((sum, n) => sum + n!, 0);
    return most != null && (ex == null || ex > most) ? [] : [{ ...a, ex }];
  });
  const without = names?.length ? gainOf("") : null;
  const all = can.flatMap((a) => {
    const gain = gainOf(a.name);
    return gain ? [{ ...a, gain }] : [];
  });
  const skills = cfg.character?.skills ?? [];
  return {
    left,
    rows: all
      .filter((a) => both(a.gain) > LEAST)
      .sort((a, b) => both(b.gain) - both(a.gain)),
    blind: can.flatMap((a) => {
      const why = feeds(skills, a.stats);
      return why ? [{ ...a, why }] : [];
    }),
    now: names?.length
      ? {
          names,
          gain: without && {
            damage: -(without.damage ?? 0),
            survival: -(without.survival ?? 0),
            whole: true,
          },
        }
      : null,
  };
}
export type Aim = "both" | "damage" | "survival";
/** The most first, and under each only cheaper ones */
export function pickAnoints(rows: AnointRow[], aim: Aim): AnointRow[] {
  const worth = (r: AnointRow) =>
    aim === "both" ? both(r.gain) : (r.gain[aim] ?? 0);
  let least = Infinity;
  return rows
    .filter((r) => worth(r) > LEAST)
    .sort((a, b) => worth(b) - worth(a) || (a.ex ?? 0) - (b.ex ?? 0))
    .filter((r) => {
      if (r.ex == null) return true;
      const keep = r.ex < least;
      least = Math.min(least, r.ex);
      return keep;
    });
}
