// What to buy for the money you have, all of it on at once: two resistances at
// their cap, or two pieces with the same kind of damage, do less than added up.
import type { Gain } from "./gains";

export interface Choice {
  id: string;
  /** one of a kind goes in: a slot, a socket */
  key: string;
  ex: number;
}
/** damage and survival multiply, so their logarithms add up */
const worthOf = (g: Gain) =>
  Math.log(Math.max(0.01, 1 + (g.damage ?? 0))) +
  Math.log(Math.max(0.01, 1 + (g.survival ?? 0)));
/** less is not worth a walk to the seller */
const LEAST = 0.005;
/** two lists closer than this are as good as each other */
const STEP = 0.001;
/** what it would take to be worth its place on the list */
const SMALL = 0.01;
/** and for all the money there is, this much more */
const DEAR = 0.03;
const ROUNDS = 6;
const MORE = 4;
interface Way<T> {
  ex: number;
  sum: number;
  picks: T[];
}

/** The most you get for the money when each does what `worth` says */
export function fill<T extends Choice>(
  list: T[],
  money: number,
  worth: (c: T) => number,
): T[] {
  const byKey = new Map<string, T[]>();
  for (const c of list)
    if (c.ex <= money && worth(c) > LEAST)
      byKey.set(c.key, [...(byKey.get(c.key) ?? []), c]);
  // every sum of money that buys more than any smaller one
  let front: Way<T>[] = [{ ex: 0, sum: 0, picks: [] }];
  for (const some of byKey.values()) {
    const all = front.flatMap((w) => [
      w,
      ...some
        .filter((c) => w.ex + c.ex <= money + 1e-9)
        .map((c) => ({
          ex: w.ex + c.ex,
          sum: w.sum + worth(c),
          picks: [...w.picks, c],
        })),
    ]);
    front = [];
    for (const w of all.sort((a, b) => a.ex - b.ex || b.sum - a.sum))
      if (!front.length || w.sum > front.at(-1)!.sum + STEP) front.push(w);
  }
  return front.at(-1)!.picks;
}

export interface Picked<T> {
  pick: T;
  /** what the rest does less without it */
  part: Gain;
}
export interface Bundle<T> {
  picks: Picked<T>[];
  gain: Gain;
  ex: number;
}
const sumOf = (list: Choice[]) => list.reduce((a, c) => a + c.ex, 0);
const lessOf = (all: Gain, rest: Gain): Gain => ({
  damage: (1 + (all.damage ?? 0)) / (1 + (rest.damage ?? 0)) - 1,
  survival: (1 + (all.survival ?? 0)) / (1 + (rest.survival ?? 0)) - 1,
  whole: true,
});

/**
 * The best list for the money. It starts from what each does alone, tries all of
 * it on together, and looks again with what each did among the others.
 * `left`: how many answers it still waits for; the list is null when nothing helps.
 */
export function bundleFor<T extends Choice>(
  list: T[],
  money: number,
  /** undefined: not yet; null: can't be said */
  tryOn: (picks: T[]) => Gain | null | undefined,
): { left: number; bundle: Bundle<T> | null } {
  const alone = list.map((c) => tryOn([c]));
  const left = alone.filter((g) => g === undefined).length;
  if (left) return { left, bundle: null };
  const worth = new Map<T, number>();
  // one of a kind can't be worn twice: where it does the most
  const top = new Map<string, T>();
  list.forEach((c, i) => {
    const g = alone[i];
    if (!g || (g.damage ?? 0) < -0.05 || (g.survival ?? 0) < -0.05) return;
    worth.set(c, worthOf(g));
    const had = top.get(c.id);
    if (!had || worth.get(had)! < worth.get(c)!) top.set(c.id, c);
  });
  const able = [...top.values()];
  const least = (c: T) => SMALL + (DEAR * c.ex) / money;
  /** how many answers the list at hand waits for */
  let waits = 0;
  const look = (picks: T[]): Bundle<T> | null => {
    const gain = tryOn(picks);
    const rests = picks.map((c) =>
      picks.length > 1
        ? tryOn(picks.filter((x) => x !== c))
        : { damage: 0, survival: 0 },
    );
    waits = [gain, ...rests].filter((g) => g === undefined).length;
    return waits || !gain
      ? null
      : {
          picks: picks.map((pick, n) => ({
            pick,
            part: lessOf(gain, rests[n] ?? gain),
          })),
          gain,
          ex: sumOf(picks),
        };
  };
  let best: Bundle<T> | null = null;
  for (let i = 0; i < ROUNDS; i++) {
    const picks = fill(able, money, (c) => worth.get(c)!);
    const now = picks.length ? look(picks) : null;
    if (waits) return { left: waits, bundle: null };
    if (!now) break;
    if (!best || worthOf(now.gain) > worthOf(best.gain)) best = now;
    // only the one that disappoints most: of two that do the same, one stays
    const drop = now.picks.map((p) => worth.get(p.pick)! - worthOf(p.part));
    const at = drop.indexOf(Math.max(...drop));
    if (drop[at] < SMALL) break;
    worth.set(now.picks[at].pick, worthOf(now.picks[at].part));
  }
  // what does nothing beside the rest goes off it again, all at once if it can
  while (best) {
    const had: Bundle<T> = best;
    const idle = had.picks.filter((p) => worthOf(p.part) < least(p.pick));
    if (!idle.length || idle.length === had.picks.length) break;
    const without = (gone: Picked<T>[]) =>
      look(had.picks.filter((p) => !gone.includes(p)).map((p) => p.pick));
    let next = without(idle);
    if (waits) return { left: waits, bundle: null };
    if (!next || worthOf(next.gain) < worthOf(had.gain) - SMALL) {
      const worst = idle.reduce((a, b) =>
        worthOf(b.part) < worthOf(a.part) ? b : a,
      );
      next = without([worst]);
      if (waits) return { left: waits, bundle: null };
    }
    if (!next) break;
    best = next;
  }
  // and the money that frees goes to what still helps
  for (let i = 0; best && i < MORE; i++) {
    const had: Bundle<T> = best;
    const picks = had.picks.map((p) => p.pick);
    const room = able.filter(
      (c) =>
        c.ex + had.ex <= money + 1e-9 && !picks.some((p) => p.key === c.key),
    );
    const tries = room.map((c) => tryOn([...picks, c]));
    const wait = tries.filter((g) => g === undefined).length;
    if (wait) return { left: wait, bundle: null };
    const adds = tries.map((g, n) =>
      g ? worthOf(g) - worthOf(had.gain) - least(room[n]) : 0,
    );
    const at = adds.indexOf(Math.max(...adds));
    if (!room.length || adds[at] <= 0) break;
    const next = look([...picks, room[at]]);
    if (waits) return { left: waits, bundle: null };
    if (!next) break;
    best = next;
  }
  best?.picks.sort(
    (a, b) =>
      worthOf(b.part) / Math.max(b.pick.ex, 0.5) -
      worthOf(a.part) / Math.max(a.pick.ex, 0.5),
  );
  return { left: 0, bundle: best };
}

/** For each key the few that could end up in a list: none is both dearer and worse */
export function fewOf<T extends Choice & { gain: Gain }>(
  list: T[],
  most = 4,
): T[] {
  const byKey = new Map<string, T[]>();
  for (const c of list) byKey.set(c.key, [...(byKey.get(c.key) ?? []), c]);
  return [...byKey.values()].flatMap((some) => {
    const out: T[] = [];
    for (const c of some.sort((a, b) => a.ex - b.ex))
      if (!out.some((o) => worthOf(o.gain) >= worthOf(c.gain))) out.push(c);
    return out.slice(-most);
  });
}
