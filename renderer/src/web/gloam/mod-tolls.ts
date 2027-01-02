// Which waystone mods you die to. The waystone you check before you open a map is
// taken to be the one you ran, so its mods stand with that run.
// No Vue here, so it can be tested alone.
import type { ParsedItem } from "@/parser";
import { statsOf } from "./maps";
import type { MapRun } from "./where";
import { tierLevel } from "./xp";

export interface Seen {
  at: number;
  tier: number;
  /** what its mods do, without the numbers; none for a plain one */
  mods: string[];
}
/** What to remember of a waystone; null when its mods or its tier are hidden */
export function seenOf(item: ParsedItem, at: number): Seen | null {
  const tier = item.mapTier ?? item.info.map?.tier;
  if (item.isUnidentified || !tier) return null;
  return { at, tier, mods: [...new Set(statsOf(item).map((s) => s.ref))] };
}

/** longer ago than this, another one may have gone in */
const RECENT_MS = 15 * 6e4;
/** Corruption and irradiation raise the level of an area by one each */
const RAISED = 2;
export function ranWith(seen: Seen | null, run: MapRun): string[] | null {
  if (!seen) return null;
  const since = run.at - seen.at;
  const over = run.area - tierLevel(seen.tier);
  return since >= 0 && since < RECENT_MS && over >= 0 && over <= RAISED
    ? seen.mods
    : null;
}

/** The same few lines come back in every run, so a run keeps their places in
 * one list */
export function placesIn(list: string[], mods: string[]): number[] {
  return mods.map((m) => {
    const at = list.indexOf(m);
    return at < 0 ? list.push(m) - 1 : at;
  });
}

export interface Toll {
  ref: string;
  /** maps with it, and in how many of them you died */
  runs: number;
  died: number;
  /** the same for maps without it */
  others: number;
  othersDied: number;
  /** too much of a difference for chance */
  sure: boolean;
}
/** maps with a mod before it says anything about it */
export const LEAST = 3;
/** With two dozen mods to look at, one in twenty would come up by luck alone */
const LUCK = 0.02;

/** How often `died` or more of these would be among `runs` maps drawn at random
 * from `all`, of which `deadly` killed you */
export function byLuck(
  died: number,
  runs: number,
  deadly: number,
  all: number,
): number {
  const choose = (n: number, k: number) => {
    let out = 1;
    for (let i = 1; i <= k; i++) out *= (n - k + i) / i;
    return out;
  };
  let sum = 0;
  for (let k = died; k <= Math.min(runs, deadly); k++) {
    if (runs - k > all - deadly) continue;
    sum += choose(deadly, k) * choose(all - deadly, runs - k);
  }
  return sum / choose(all, runs);
}

/** The runs whose waystone is known */
export const known = (runs: MapRun[]) => runs.filter((r) => r.mods);

/** Every mod you ran often enough, the deadliest first */
export function tollsOf(runs: MapRun[], list: string[]): Toll[] {
  const all = known(runs);
  const deadly = all.filter((r) => r.deaths).length;
  return list
    .flatMap((ref, i) => {
      const on = all.filter((r) => r.mods!.includes(i));
      if (on.length < LEAST || on.length === all.length) return [];
      const died = on.filter((r) => r.deaths).length;
      return [
        {
          ref,
          runs: on.length,
          died,
          others: all.length - on.length,
          othersDied: deadly - died,
          sure: byLuck(died, on.length, deadly, all.length) < LUCK,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.sure) - Number(a.sure) ||
        b.died / b.runs - a.died / a.runs ||
        b.runs - a.runs,
    );
}

/** "You died in 5 of 6 maps with it, and in 3 of 20 without." */
export const sayToll = (t: Toll) =>
  `You died in ${t.died} of ${t.runs} maps with it, and in ${t.othersDied} of ${t.others} without.`;
/** what the mod does, with an X for the number */
export const sayMod = (ref: string) => ref.replace(/#/g, "X");
