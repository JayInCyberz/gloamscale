// Changing a passive tree by hand: a click takes the shortest way to a point, a
// click on one you have gives it back with whatever hung on it. No Vue here.
import type { Lane, TreeSpec } from "./config";
import { classOf, lanesOf, mark, startOf, type TreeData } from "./tree";

/** where a tree can grow from without spending anything */
function rootsOf(data: TreeData, spec: TreeSpec): number[] {
  const { name, ascendancy } = classOf(data, spec);
  const out = [startOf(data, name)];
  for (const n of data.nodes.values())
    if (ascendancy && n.ascendancy === ascendancy && n.kind === "s")
      out.push(n.id);
  return out.filter((id): id is number => id != null);
}

/** a point of one weapon set can hang on one of both, not the other way round */
const holds = (own: Lane | undefined, lane: Lane) => own === 0 || own === lane;

/** Everything of a lane that is joined to the start */
function joined(data: TreeData, spec: TreeSpec, lane: Lane): Set<number> {
  const lanes = lanesOf(spec);
  const seen = new Set(rootsOf(data, spec));
  const todo = [...seen];
  for (let id = todo.pop(); id != null; id = todo.pop())
    for (const next of data.next.get(id) ?? []) {
      const own = lanes.get(next);
      if (own === undefined || !holds(own, lane) || seen.has(next)) continue;
      seen.add(next);
      todo.push(next);
    }
  return seen;
}

/** The points to take on the shortest way there, null when there is none */
export function pathTo(
  data: TreeData,
  spec: TreeSpec,
  to: number,
  lane: Lane,
): number[] | null {
  const goal = data.nodes.get(to);
  if (!goal || goal.kind === "s") return null;
  const { ascendancy } = classOf(data, spec);
  if (goal.ascendancy && goal.ascendancy !== ascendancy) return null;
  // ascendancy points count for both weapon sets
  const on: Lane = goal.ascendancy ? 0 : lane;
  const lanes = lanesOf(spec);
  const from = new Set(joined(data, spec, on));
  // points that hang on nothing the tables know still count as yours
  for (const [id, own] of lanes) if (holds(own, on)) from.add(id);
  const back = new Map<number, number>();
  let edge = [...from];
  while (edge.length) {
    const next: number[] = [];
    for (const id of edge)
      for (const n of data.next.get(id) ?? []) {
        const p = data.nodes.get(n)!;
        if (from.has(n) || back.has(n) || p.kind === "s") continue;
        if (p.only && p.only !== ascendancy) continue;
        // one of the other weapon set is in the way
        if (lanes.has(n) && !holds(lanes.get(n), on)) continue;
        back.set(n, id);
        if (n === to) {
          const out = [n];
          for (let at = id; !from.has(at); at = back.get(at)!) out.push(at);
          return out.reverse();
        }
        next.push(n);
      }
    edge = next;
  }
  return null;
}

export function takePoint(
  data: TreeData,
  spec: TreeSpec,
  id: number,
  lane: Lane,
): TreeSpec {
  const path = pathTo(data, spec, id, lane);
  if (!path) return spec;
  return mark(spec, path, data.nodes.get(id)!.ascendancy ? 0 : lane);
}

/** Gives a point back, and those that are cut off without it */
export function dropPoint(
  data: TreeData,
  spec: TreeSpec,
  id: number,
): TreeSpec {
  const all = (s: TreeSpec) =>
    new Set(
      ([0, 1, 2, 3] as Lane[]).flatMap((lane) => [...joined(data, s, lane)]),
    );
  const before = all(spec);
  const out = mark(spec, [id], null);
  const after = all(out);
  const cut = out.nodes.filter((n) => before.has(n) && !after.has(n));
  return cut.length ? mark(out, cut, null) : out;
}

/** A tree to begin with: nothing taken yet */
export function newTree(
  data: TreeData,
  className: string,
  ascendancy: string,
): TreeSpec | null {
  const hit = Object.entries(data.classes).find(([, c]) => c.n === className);
  if (!hit) return null;
  const [id, { a }] = hit;
  return {
    title: "My tree",
    version: data.version,
    classId: Number(id),
    ascendancy: Object.entries(a).find(([, n]) => n === ascendancy)?.[0] ?? "",
    nodes: [],
    sets: {},
    attrs: {},
  };
}
