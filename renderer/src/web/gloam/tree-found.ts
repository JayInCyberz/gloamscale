// The points a search on the tree finds: how far each is from yours, nearest first.
import type { TreeSpec } from "./config";
import { classOf, lanesOf, type TreeData } from "./tree";
import { pathTo } from "./tree-edit";

export interface FoundPoint {
  id: number;
  /** you have it */
  mine: boolean;
  /** the points to take to get there, itself included; empty when there is no way */
  path: number[];
}

/** Notables and keystones among the hits; all kinds when there are only small ones */
export function foundPoints(
  data: TreeData,
  hits: Iterable<number>,
  tree: TreeSpec,
  most = 6,
): { list: FoundPoint[]; more: number } {
  const own = lanesOf(tree);
  const { ascendancy } = classOf(data, tree);
  const all = [...hits].filter((id) => {
    const n = data.nodes.get(id)!;
    return (
      n.kind !== "s" &&
      (!n.ascendancy || n.ascendancy === ascendancy) &&
      (!n.only || n.only === ascendancy)
    );
  });
  const big = all.filter((id) => /^[nk]$/.test(data.nodes.get(id)!.kind));
  const list = (big.length ? big : all).map((id): FoundPoint => {
    const mine = own.has(id);
    return { id, mine, path: mine ? [] : (pathTo(data, tree, id, 0) ?? []) };
  });
  const far = (p: FoundPoint) => (p.mine ? 0 : p.path.length || 999);
  list.sort((a, b) => far(a) - far(b));
  return {
    list: list.slice(0, most),
    more: Math.max(0, list.length - most),
  };
}
