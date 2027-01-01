// The passive tree you marked as yours, when it is enough of one to reckon with.
import type { GloamConfig, Lane, TreeSpec } from "./config";
import { countPoints, type Needs, planTree, type TreeData } from "./tree";

/** the points everyone has from quests by the end of the campaign */
export const QUESTS = 24;
export const pointsAt = (level: number) => level - 1 + QUESTS;
/** with fewer marked than this, most of what you have isn't marked yet */
const MOST = 0.6;
export function ownTree(cfg: GloamConfig): TreeSpec | null {
  const spec = cfg.myTree?.spec;
  return spec && spec.nodes.length >= MOST * pointsAt(cfg.level) ? spec : null;
}

const ASCENDED: Array<[level: number, points: number]> = [
  [75, 8],
  [65, 6],
  [45, 4],
  [0, 2],
];
/** The guide's tree with no more points than your level gives, its best ones first */
export function treeAt(
  data: TreeData,
  goal: TreeSpec,
  level: number,
  needs: Needs,
): TreeSpec {
  const n = countPoints(data, goal);
  const sets = Math.max(...n.sets);
  const have = pointsAt(level);
  const asc = ASCENDED.find(([at]) => level >= at)![1];
  if (n.main + sets <= have && n.ascendancy <= asc) return goal;
  const part = Math.min(1, have / (n.main + sets));
  const left = {
    0: Math.floor(n.main * part),
    1: Math.floor(n.sets[1] * part),
    2: Math.floor(n.sets[2] * part),
    3: Math.floor(n.sets[3] * part),
    asc,
  };
  const nodes: number[] = [];
  const own: TreeSpec["sets"] = {};
  const took = new Set<number>();
  const plan = planTree(data, null, goal, needs);
  for (const s of plan.steps) {
    for (const { id, lane } of s.path) {
      if (took.has(id) || left[s.lane] <= 0) continue;
      left[s.lane] -= 1;
      took.add(id);
      nodes.push(id);
      if (lane) (own[lane as Exclude<Lane, 0>] ??= []).push(id);
    }
  }
  // some ascendancies hang on points the tree file has no way to
  for (const id of plan.loose) {
    if (!data.nodes.get(id)?.ascendancy || left.asc <= 0) continue;
    left.asc -= 1;
    nodes.push(id);
  }
  return { ...goal, nodes, sets: own };
}
