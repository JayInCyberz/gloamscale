// The passive tree: your points beside a build's points, and which to take next.
// Tree data comes from Path of Building (tools/make-tree.py). Values are rules of thumb.
import { Element, ELEMENTS, Lane, RES_CAP, TreeSpec } from "./config";
import { type PlayStyle, uselessFor } from "./style";

// ---------------------------------------------------------------- the data

export interface TreeNode {
  id: number;
  name: string;
  stats: string[];
  x: number;
  y: number;
  /** k keystone, j jewel socket, a attribute, n notable, s start */
  kind: "" | "k" | "j" | "a" | "n" | "s";
  ascendancy?: string;
  starts?: string[];
  /** quest rewards and the like, which cost no point */
  free?: boolean;
  /** only exists for one ascendancy */
  only?: string;
  /** what it is for some classes: { Shadow: … } */
  byClass?: Record<string, { n: string; s: string[] }>;
}
export interface TreeEdge {
  a: TreeNode;
  b: TreeNode;
  /** middle of the circle, for a curved line */
  cx?: number;
  cy?: number;
}
export interface TreeData {
  version: string;
  classes: Record<number, { n: string; a: Record<string, string> }>;
  nodes: Map<number, TreeNode>;
  edges: TreeEdge[];
  next: Map<number, number[]>;
}

export interface RawTree {
  version: string;
  classes: TreeData["classes"];
  nodes: Array<{
    i: number;
    n: string;
    x: number;
    y: number;
    s?: string[];
    k?: TreeNode["kind"];
    a?: string;
    c?: string[];
    f?: number;
    l?: string;
    o?: TreeNode["byClass"];
  }>;
  edges: number[][];
}

export function openTree(raw: RawTree): TreeData {
  const nodes = new Map<number, TreeNode>();
  for (const n of raw.nodes) {
    nodes.set(n.i, {
      id: n.i,
      // the game's data calls the class starts SIX, MARAUDER and so on
      name: n.c?.join(" and ") || n.n,
      stats: n.s ?? [],
      x: n.x,
      y: n.y,
      kind: n.k ?? "",
      ascendancy: n.a,
      starts: n.c,
      free: n.f === 1,
      only: n.l,
      byClass: n.o,
    });
  }
  const next = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    const list = next.get(a);
    if (list) list.push(b);
    else next.set(a, [b]);
  };
  const edges: TreeEdge[] = [];
  for (const [i, j, cx, cy] of raw.edges) {
    const a = nodes.get(i)!;
    const b = nodes.get(j)!;
    // class start to ascendancy start is a jump, not a path
    if (a.ascendancy !== b.ascendancy) continue;
    link(i, j);
    link(j, i);
    edges.push({ a, b, cx, cy });
  }
  return { version: raw.version, classes: raw.classes, nodes, edges, next };
}

export function classOf(data: TreeData, spec: TreeSpec) {
  const cls = data.classes[spec.classId];
  return {
    name: cls?.n ?? "",
    ascendancy: cls?.a[spec.ascendancy] ?? "",
  };
}

/** The name and stats of a point for this class and tree */
export function describe(node: TreeNode, className: string, spec?: TreeSpec) {
  const own = node.byClass?.[className];
  if (own) return { name: own.n, stats: own.s };
  const attr = node.kind === "a" && spec?.attrs[node.id];
  if (attr) return { name: attr, stats: [`+5 to ${attr}`] };
  return { name: node.name, stats: node.stats };
}

// ------------------------------------------------------------ point values

/** share of the build's weight one typical small point is worth: [text, stat, amount of one point] */
const WORTH: Array<[RegExp, string, number]> = [
  [
    /increased (Critical Hit Chance|.*Critical Hit Chance for Attacks)/,
    "critChance",
    10,
  ],
  [/increased Critical Hit Chance (with Daggers|while Dual)/, "critChance", 10],
  [/increased Critical Damage Bonus/, "critDamage", 15],
  [/increased (Attack|Skill) Speed/, "attackSpeed", 3],
  [
    /increased (Physical|Attack|Melee|Cold|Chaos|Elemental)? ?Damage( with (Daggers|One Handed Weapons|One Handed Melee Weapons|Attacks|Ambushing Skills|Hits.*))?$/,
    "physPct",
    10,
  ],
  [/increased (Elemental|Physical|Cold) Damage with Attacks/, "physPct", 12],
  [/increased Damage (while Dual Wielding|with Hits against)/, "physPct", 12],
  [/Penetrates [\d.]+% (Cold|Elemental) Resistances?/, "flatCold", 6],
  [/Damage as Extra (Cold|Physical|Chaos) Damage/, "physPct", 3],
  [/to Maximum Darkness/, "darkness", 5],
  [/Darkness/, "darkness", 10],
  [/increased Movement Speed/, "moveSpeed", 3],
  [/increased maximum Life$/, "life", 3],
  [/to maximum Life$/, "life", 12],
  [/increased maximum Energy Shield/, "es", 12],
  [
    /increased (Armour and |)Evasion( Rating| and Energy Shield|)/,
    "evasion",
    15,
  ],
  [/Deflection Rating equal to/, "evasion", 6],
  [/to Strength$/, "str", 8],
  [/to Dexterity$/, "dex", 8],
  [/to Intelligence$/, "int", 8],
  [/to (all|any) Attributes?$/, "allAttr", 5],
  [/increased Accuracy Rating/, "accuracy", 10],
  [/to Spirit$/, "spirit", 5],
  [/increased (Rarity|Quantity) of Items/, "rarity", 6],
];
/** lines that do nothing for daggers */
const NOT_OURS =
  /\b(Minions?|Companions?|Shades|Allies|Totems?|Reviving|Bows?|Crossbows?|Quarterstaves|Spears?|Flails?|Maces?|Axes|Swords?|Wands?|Sceptres?|Staves|Two Handed|Unarmed|Shields?|Shapeshifted|Spells?|Warcry|Warcries|Slam|Projectiles?|Thorns|Block(ed)?|Traps?|Ballistas?|Channelling|Fissures|Fragment|Archon|Heralds?|Parr(y|ied|ying)|Rage|Boosted|Readied|Pinned|Ignited|Burning|Jagged|Glory|Penalty|up to)\b/;
/** the same for any other build: only what no way to play here counts */
const NOBODYS = /\b(Shades|Thorns|Penalty|up to|Allies)\b/;
const lineFits = (line: string, s?: PlayStyle) =>
  !s || s.eclipse
    ? !NOT_OURS.test(line)
    : !NOBODYS.test(line) && !uselessFor(line, s) && !offHand(line, s);
/** weapons in the words of the tree, which uselessFor knows only from items */
const TREE_WEAPONS: Array<[RegExp, RegExp]> = [
  [/\bBows?\b/, /^Bow$/],
  [/\bCrossbows?\b/, /^Crossbow$/],
  [/\bQuarterstaves\b/, /^Warstaff$/],
  [/\bSpears?\b/, /^Spear$/],
  [/\bFlails?\b/, /^Flail$/],
  [/\bMaces?\b/, /Mace$/],
  [/\bAxes\b/, /Axe$/],
  [/\bSwords?\b/, /Sword$/],
  [/\bDaggers?\b/, /^Dagger$/],
  [/\bTwo Handed\b/, /^(Two Hand .*|Warstaff|Talisman)$/],
  [/\bShields?\b(?<!Energy Shield)/, /^(Shield|Targe|CrestShield|Buckler)$/],
];
const offHand = (line: string, s: PlayStyle) =>
  s.held.length > 0 &&
  TREE_WEAPONS.some(
    ([word, kind]) => word.test(line) && !s.held.some((w) => kind.test(w)),
  );
/** what the dagger list has no word for */
const WORTH_MORE: Array<[RegExp, string, number]> = [
  [/increased Spell Damage/, "spellDmg", 10],
  [/increased Cast Speed/, "castSpeed", 3],
  [/^Minions deal/, "minionDmg", 10],
  [/^Minions have [\d.]+% increased (Attack|Cast)/, "minionDmg", 4],
  [/^Minions have/, "minionDmg", 14],
  [/increased Projectile Damage/, "projLevel", 10],
  [/increased (Fire|Cold|Lightning|Chaos|Elemental) Damage$/, "typeDmg", 10],
  [/increased Elemental Damage with Attacks/, "attackEle", 12],
  [/increased (Trap|Totem|Grenade) Damage/, "extraDmg", 10],
  [/Damage as Extra/, "extraDmg", 4],
  [/Penetrates/, "extraDmg", 6],
  [/increased Armour$/, "armourStat", 15],
  [/increased maximum Mana$/, "mana", 4],
  [/increased Mana Regeneration/, "mana", 10],
];

/** a line with a condition counts for half: it is not on all the time */
const SOMETIMES =
  /\b(if you|while (?!Dual)|when|against|for each|per|Recently|Opening Blows|at least)\b/;
export const STAT_WORDS: Record<string, string> = {
  coldRes: "cold res",
  chaosRes: "chaos res",
  lightRes: "lightning res",
  fireRes: "fire res",
  critChance: "crit chance",
  critDamage: "crit damage",
  attackSpeed: "attack speed",
  physPct: "damage",
  flatCold: "cold penetration",
  darkness: "Darkness",
  moveSpeed: "movement speed",
  life: "life",
  es: "energy shield",
  evasion: "evasion",
  str: "Strength",
  dex: "Dexterity",
  int: "Intelligence",
  allAttr: "attributes",
  accuracy: "accuracy",
  spirit: "Spirit",
  rarity: "rarity",
  spellDmg: "spell damage",
  castSpeed: "cast speed",
  minionDmg: "minions",
  projLevel: "projectile damage",
  typeDmg: "damage",
  attackEle: "elemental damage",
  extraDmg: "damage",
  armourStat: "armour",
  mana: "mana",
};
const RES_KEYS: Record<Element, string> = {
  cold: "coldRes",
  chaos: "chaosRes",
  lightning: "lightRes",
  fire: "fireRes",
};

/** resistance one line gives you: "+5% to Cold and Lightning Resistances" */
export function resFrom(line: string): Partial<Record<Element, number>> {
  const m = /^\+(\d+)% to (.+?) Resistances?$/.exec(line);
  if (!m || /maximum/i.test(m[2])) return {};
  const all = /^all( elemental)?$/i.exec(m[2]);
  const which = all
    ? ELEMENTS.filter((el) => !all[1] || el !== "chaos")
    : ELEMENTS.filter((el) => m[2].toLowerCase().includes(el));
  return Object.fromEntries(which.map((el) => [el, Number(m[1])]));
}

export interface Needs {
  weights: Record<string, number>;
  res: Partial<Record<Element, number | null>>;
  /** left out, points are judged for the dagger Assassin */
  style?: PlayStyle;
}
export interface Worth {
  value: number;
  /** stat to value, for saying why */
  by: Record<string, number>;
}

export function worthOf(stats: string[], needs: Needs): Worth {
  const by: Record<string, number> = {};
  const add = (key: string, v: number) => {
    if (v > 0) by[key] = (by[key] ?? 0) + v;
  };
  for (const line of stats) {
    const res = resFrom(line);
    for (const el of ELEMENTS) {
      const gain = res[el];
      if (!gain) continue;
      const now = needs.res[el];
      // past 75% it does nothing
      const used =
        now == null ? gain : Math.max(0, Math.min(gain, RES_CAP - now));
      add(RES_KEYS[el], (needs.weights[RES_KEYS[el]] ?? 0) * (used / 5));
    }
    if (
      !lineFits(line, needs.style) ||
      /reduced|less|Hits against you/.test(line)
    ) {
      continue;
    }
    const other = needs.style && !needs.style.eclipse;
    const rule = (other ? [...WORTH_MORE, ...WORTH] : WORTH).find(([re]) =>
      re.test(line),
    );
    if (!rule) continue;
    const amount = Number(/[\d.]+/.exec(line)?.[0] ?? 0);
    const share = (SOMETIMES.test(line) ? 0.5 : 1) * (amount / rule[2]);
    add(rule[1], (needs.weights[rule[1]] ?? 0) * share);
  }
  return { value: Object.values(by).reduce((a, b) => a + b, 0), by };
}

/** What a big point is worth before its stats: the build's author picked it for a reason */
const PICKED: Partial<Record<TreeNode["kind"], number>> = { n: 4, j: 5, k: 8 };

// ---------------------------------------------------------------- compare

const LANES = [1, 2, 3] as const;
export const laneOf = (spec: TreeSpec, id: number): Lane =>
  LANES.find((n) => spec.sets[n]?.includes(id)) ?? 0;

export function lanesOf(spec: TreeSpec): Map<number, Lane> {
  const out = new Map<number, Lane>(spec.nodes.map((id) => [id, 0]));
  for (const n of LANES) for (const id of spec.sets[n] ?? []) out.set(id, n);
  return out;
}

export function startOf(data: TreeData, className: string) {
  for (const n of data.nodes.values()) {
    if (n.starts?.includes(className)) return n.id;
  }
  return null;
}
function ascendStartOf(data: TreeData, name: string) {
  for (const n of data.nodes.values()) {
    if (n.ascendancy === name && n.kind === "s") return n.id;
  }
  return null;
}

/** Points spent, the way the game counts them */
export function countPoints(data: TreeData, spec: TreeSpec) {
  const out = { main: 0, ascendancy: 0, sets: [0, 0, 0, 0], unknown: 0 };
  const lanes = lanesOf(spec);
  for (const [id, lane] of lanes) {
    const n = data.nodes.get(id);
    if (!n) out.unknown += 1;
    else if (n.kind === "s" || n.free) continue;
    else if (n.ascendancy) out.ascendancy += 1;
    else if (lane) out.sets[lane] += 1;
    else out.main += 1;
  }
  return out;
}

export interface Step {
  /** the lane it is planned for; "asc" spends ascendancy points */
  lane: Lane | "asc";
  /** in the order to take them */
  path: Array<{ id: number; lane: Lane }>;
  /** the point it is for */
  goal: number;
  value: number;
  /** value for each point spent */
  rate: number;
  by: Record<string, number>;
  /** a shorter way that leaves the build's path */
  shortcut?: { path: number[]; saves: number; refundLater: number };
}

export interface TreePlan {
  steps: Step[];
  /** points of the build no path reaches: a jewel or an item gives them */
  loose: number[];
  /** yours but not the build's, in an order that never cuts your tree */
  refund: number[];
  /** not the build's either, but your other points hang on them for now */
  keep: number[];
  /** you have it in one weapon set, the build in another or in both */
  move: Array<{ id: number; from: Lane; to: Lane }>;
}

interface Way {
  from: number | null;
  dist: number;
  value: number;
}
/** Shortest ways from what you have; of two equally short ones the more useful */
function ways(
  data: TreeData,
  have: Set<number>,
  can: (id: number) => boolean,
  value: (id: number) => number,
): Map<number, Way> {
  const seen = new Map<number, Way>();
  let edge: number[] = [];
  for (const id of have) {
    seen.set(id, { from: null, dist: 0, value: 0 });
    edge.push(id);
  }
  for (let dist = 1; edge.length; dist++) {
    const found: number[] = [];
    for (const at of edge) {
      const base = seen.get(at)!.value;
      for (const to of data.next.get(at) ?? []) {
        const known = seen.get(to);
        if (known ? known.dist < dist : !can(to)) continue;
        const v = base + value(to);
        if (!known) found.push(to);
        else if (known.value >= v) continue;
        seen.set(to, { from: at, dist, value: v });
      }
    }
    edge = found;
  }
  return seen;
}
function walk(seen: Map<number, Way>, to: number) {
  const path: number[] = [];
  for (let at = to; ;) {
    const way = seen.get(at)!;
    if (way.from == null) break;
    path.unshift(at);
    at = way.from;
  }
  return path;
}

/** Points that still hang together with the start, weapon sets on top of the shared ones */
function connected(data: TreeData, start: Set<number>, own: Map<number, Lane>) {
  const none = () => 0;
  const main = ways(data, start, (id) => own.get(id) === 0, none);
  const out = new Set(main.keys());
  for (const n of LANES) {
    const set = ways(
      data,
      start,
      (id) => own.get(id) === 0 || own.get(id) === n,
      none,
    );
    for (const id of set.keys()) if (own.get(id) === n) out.add(id);
  }
  return out;
}

export function planTree(
  data: TreeData,
  mine: TreeSpec | null,
  target: TreeSpec,
  needs: Needs,
  /** points a later stage of the build takes: no reason to give them back */
  later: Set<number> = new Set(),
): TreePlan {
  const who = classOf(data, target);
  const start = startOf(data, who.name);
  const ascStart = ascendStartOf(data, who.ascendancy);
  const roots = new Set([start, ascStart].filter((x) => x != null));
  const known = (spec: TreeSpec) =>
    new Map(
      [...lanesOf(spec)].filter(([id]) => {
        const n = data.nodes.get(id);
        return n && n.kind !== "s" && !n.free;
      }),
    );
  const goal = known(target);
  const own = mine ? known(mine) : new Map<number, Lane>();
  const isAsc = (id: number) => data.nodes.get(id)!.ascendancy != null;

  const worths = new Map<number, Worth>();
  const worth = (id: number) => {
    let w = worths.get(id);
    if (!w) {
      const node = data.nodes.get(id)!;
      w = worthOf(describe(node, who.name, target).stats, needs);
      const extra = goal.has(id) ? (PICKED[node.kind] ?? 0) : 0;
      w = { value: w.value + extra, by: w.by };
      worths.set(id, w);
    }
    return w;
  };
  const value = (id: number) => worth(id).value;
  /** every point this class can walk through */
  const open = (id: number) => {
    const n = data.nodes.get(id)!;
    return n.kind !== "s" && !n.free && (!n.only || n.only === who.ascendancy);
  };

  const steps: Step[] = [];
  const loose: number[] = [];
  const lanes: Array<Lane | "asc"> = [0, 1, 2, 3, "asc"];
  for (const lane of lanes) {
    const inLane = (l: Lane) => l === 0 || l === lane;
    const have = new Set(roots);
    for (const [id, l] of own) {
      // never build on a point that is up for a refund
      if (inLane(l) && isAsc(id) === (lane === "asc") && goal.has(id)) {
        have.add(id);
      }
    }
    const missing = new Set<number>();
    for (const [id, l] of goal) {
      const here = lane === "asc" ? isAsc(id) : !isAsc(id) && l === lane;
      if (here && !have.has(id)) missing.add(id);
    }
    const can = (id: number) =>
      goal.has(id) && isAsc(id) === (lane === "asc") && inLane(goal.get(id)!);
    while (missing.size) {
      const seen = ways(data, have, can, value);
      const reach = [...missing].filter((id) => seen.has(id));
      if (!reach.length) {
        loose.push(...missing);
        break;
      }
      const big = reach.filter((id) => PICKED[data.nodes.get(id)!.kind]);
      // then the small points nothing else leads on from
      const ends = reach.filter((id) =>
        (data.next.get(id) ?? []).every(
          (to) => !missing.has(to) || seen.get(to)!.dist <= seen.get(id)!.dist,
        ),
      );
      const rate = (id: number) => seen.get(id)!.value / seen.get(id)!.dist;
      const best = (big.length ? big : ends.length ? ends : reach).reduce(
        (a, b) =>
          rate(b) > rate(a) ||
          (rate(b) === rate(a) && seen.get(b)!.dist < seen.get(a)!.dist)
            ? b
            : a,
      );
      // stop at the first big point on the way, so each step is one thing to do
      const whole = walk(seen, best);
      const stop = whole.findIndex((id) => PICKED[data.nodes.get(id)!.kind]);
      const path = stop === -1 ? whole : whole.slice(0, stop + 1);
      const end = path[path.length - 1];
      const by: Record<string, number> = {};
      for (const id of path) {
        for (const [k, v] of Object.entries(worth(id).by)) {
          by[k] = (by[k] ?? 0) + v;
        }
      }
      const step: Step = {
        lane,
        path: path.map((id) => ({ id, lane: goal.get(id)! })),
        goal: end,
        value: seen.get(end)!.value,
        rate: rate(end),
        by,
      };
      if (lane === 0 && path.length > 2) {
        const short = walk(
          ways(data, have, (id) => open(id) && !isAsc(id), value),
          end,
        );
        const saves = path.length - short.length;
        if (saves >= 2) {
          step.shortcut = {
            path: short,
            saves,
            refundLater: short.filter((id) => !goal.has(id)).length,
          };
        }
      }
      steps.push(step);
      for (const id of path) {
        have.add(id);
        missing.delete(id);
      }
    }
  }

  // ---- what to give back
  const refund: number[] = [];
  const left = new Map(own);
  const extra = [...own.keys()].filter((id) => !goal.has(id) && !later.has(id));
  let whole = connected(data, roots, left);
  for (;;) {
    const free = extra
      .filter((id) => left.has(id))
      .sort((a, b) => value(a) - value(b))
      .find((id) => {
        const without = new Map(left);
        without.delete(id);
        const now = connected(data, roots, without);
        return [...whole].every((other) => other === id || now.has(other));
      });
    if (free == null) break;
    left.delete(free);
    refund.push(free);
    whole = connected(data, roots, left);
  }
  return {
    steps,
    loose,
    refund,
    keep: extra.filter((id) => left.has(id)),
    move: [...own].flatMap(([id, from]) => {
      const to = goal.get(id);
      return to == null || to === from ? [] : [{ id, from, to }];
    }),
  };
}

/** A dull step can lead to a great one, so a lane is as good as its best stretch from here */
function promise(steps: Step[]) {
  let value = 0;
  let points = 0;
  let best = 0;
  for (const s of steps) {
    value += s.value;
    points += s.path.length;
    best = Math.max(best, value / points);
  }
  return best;
}
/** One list from the lanes: best value first, each lane kept in its own order. `cost` leaves out
 * points an earlier step already took. */
export function inOrder(steps: Step[]): Array<Step & { cost: number }> {
  const left = new Map<Step["lane"], Step[]>();
  for (const s of steps) left.set(s.lane, [...(left.get(s.lane) ?? []), s]);
  const out: Array<Step & { cost: number }> = [];
  const taken = new Set<number>();
  for (;;) {
    const open = [...left.values()].filter((l) => l.length);
    if (!open.length) return out;
    const s = open.reduce((a, b) => (promise(b) > promise(a) ? b : a)).shift()!;
    out.push({ ...s, cost: s.path.filter((p) => !taken.has(p.id)).length });
    for (const p of s.path) taken.add(p.id);
  }
}

/** The points of a step, with those of earlier steps it hangs on when it is taken out of turn */
export function chain(
  data: TreeData,
  mine: TreeSpec,
  steps: Step[],
  step: Step,
): Step["path"] {
  const path = [...step.path];
  const own = new Set(mine.nodes);
  const before = steps
    .slice(
      0,
      steps.findIndex((s) => s.goal === step.goal),
    )
    .map((s) => s.path)
    .reverse();
  for (const earlier of before) {
    const at = (id: number) => data.next.get(id) ?? [];
    if (
      at(path[0].id).some(
        (id) => own.has(id) || data.nodes.get(id)!.kind === "s",
      )
    ) {
      break;
    }
    const joint = earlier.findIndex((p) => at(path[0].id).includes(p.id));
    if (joint !== -1) path.unshift(...earlier.slice(0, joint + 1));
  }
  return path;
}

export interface ResSource {
  goal: number;
  path: number[];
  gain: Partial<Record<Element, number>>;
  /** points of the path the build takes as well */
  inBuild: number;
}

/** The cheapest cold and chaos resistance around the tree you have */
export function nearRes(
  data: TreeData,
  mine: TreeSpec,
  target: TreeSpec | null,
  needs: Needs,
  goals: Partial<Record<Element, number>>,
): ResSource[] {
  const who = classOf(data, mine);
  const start = startOf(data, who.name);
  const have = new Set(start == null ? [] : [start]);
  for (const [id, lane] of lanesOf(mine)) {
    const n = data.nodes.get(id);
    if (n && lane === 0 && !n.ascendancy && !n.free) have.add(id);
  }
  const wanted = ELEMENTS.filter(
    (el) => goals[el] != null && (needs.res[el] ?? goals[el]!) < goals[el]!,
  );
  const gainOf = (id: number) => {
    const out: Partial<Record<Element, number>> = {};
    for (const line of describe(data.nodes.get(id)!, who.name).stats) {
      const res = resFrom(line);
      for (const el of wanted) {
        if (res[el]) out[el] = (out[el] ?? 0) + res[el]!;
      }
    }
    return out;
  };
  const sum = (g: Partial<Record<Element, number>>) =>
    Object.values(g).reduce((a, b) => a + b, 0);
  const worth = new Map<number, number>();
  const value = (id: number) => {
    if (!worth.has(id)) worth.set(id, sum(gainOf(id)));
    return worth.get(id)!;
  };
  const seen = ways(
    data,
    have,
    (id) => {
      const n = data.nodes.get(id)!;
      return (
        n.kind !== "s" &&
        !n.free &&
        !n.ascendancy &&
        (!n.only || n.only === who.ascendancy)
      );
    },
    value,
  );
  const inBuild = target ? lanesOf(target) : new Map<number, Lane>();
  const found = [...seen]
    .filter(([id, w]) => w.dist > 0 && w.dist <= 8 && value(id) > 0)
    .sort(([, a], [, b]) => b.value / b.dist - a.value / a.dist);
  const out: ResSource[] = [];
  const used = new Set<number>();
  for (const [id] of found) {
    const path = walk(seen, id);
    if (used.has(id) || path.every((p) => used.has(p) || !value(p))) continue;
    // a second stop on the same way is one row, not two
    if (path.some((p) => value(p) && used.has(p))) continue;
    for (const p of path) if (value(p)) used.add(p);
    const gain: Partial<Record<Element, number>> = {};
    for (const p of path) {
      for (const [el, v] of Object.entries(gainOf(p))) {
        gain[el as Element] = (gain[el as Element] ?? 0) + v;
      }
    }
    out.push({
      goal: id,
      path,
      gain,
      inBuild: path.filter((p) => inBuild.has(p)).length,
    });
    if (out.length === 3) break;
  }
  return out;
}

export interface NearPoint {
  goal: number;
  path: number[];
}
/**
 * Every big point close to your tree and the small ones right beside it, with the
 * way there. Which of them helps is for the damage engine to say.
 */
export function nearPoints(
  data: TreeData,
  mine: TreeSpec,
  within = 5,
  most = 80,
): NearPoint[] {
  const who = classOf(data, mine);
  const start = startOf(data, who.name);
  const have = new Set(start == null ? [] : [start]);
  for (const [id, lane] of lanesOf(mine)) {
    const n = data.nodes.get(id);
    if (n && lane === 0 && !n.ascendancy && !n.free) have.add(id);
  }
  const taken = lanesOf(mine);
  const seen = ways(
    data,
    have,
    (id) => {
      const n = data.nodes.get(id)!;
      return (
        n.kind !== "s" &&
        !n.free &&
        !n.ascendancy &&
        !taken.has(id) &&
        (!n.only || n.only === who.ascendancy)
      );
    },
    // through damage rather than past it, when both are as short
    (id) =>
      describe(data.nodes.get(id)!, who.name).stats.some((l) =>
        /damage|crit|speed|penetrat/i.test(l),
      )
        ? 1
        : 0,
  );
  return [...seen]
    .filter(([id, w]) => {
      if (!w.dist || w.dist > within) return false;
      const { kind } = data.nodes.get(id)!;
      return kind === "n" || kind === "k" || (kind === "" && w.dist <= 2);
    })
    .sort((a, b) => a[1].dist - b[1].dist)
    .slice(0, most)
    .map(([goal]) => ({ goal, path: walk(seen, goal) }));
}
/** The best for each point spent, leaving out what shares its way with a better one */
export function bestNear(
  found: Array<NearPoint & { more: number }>,
  many = 5,
): Array<NearPoint & { more: number }> {
  const rate = (p: NearPoint & { more: number }) => p.more / p.path.length;
  const out: typeof found = [];
  const used = new Set<number>();
  for (const p of found
    .filter((x) => x.more > 0.002)
    .sort((a, b) => rate(b) - rate(a) || b.more - a.more)) {
    if (p.path.some((id) => used.has(id))) continue;
    for (const id of p.path) used.add(id);
    out.push(p);
    if (out.length === many) break;
  }
  return out;
}

/** Jewel sockets you hold, and the closest ones you don't with the points they cost */
export function socketsOf(data: TreeData, mine: TreeSpec) {
  const who = classOf(data, mine);
  const start = startOf(data, who.name);
  const have = new Set(start == null ? [] : [start]);
  const held: number[] = [];
  for (const [id, lane] of lanesOf(mine)) {
    const n = data.nodes.get(id);
    if (!n) continue;
    if (n.kind === "j") held.push(id);
    if (lane === 0 && !n.ascendancy && !n.free) have.add(id);
  }
  const seen = ways(
    data,
    have,
    (id) => {
      const n = data.nodes.get(id)!;
      return (
        n.kind !== "s" &&
        !n.free &&
        !n.ascendancy &&
        (!n.only || n.only === who.ascendancy)
      );
    },
    () => 0,
  );
  const near = [...seen]
    .filter(
      ([id, w]) =>
        w.dist > 0 && !held.includes(id) && data.nodes.get(id)!.kind === "j",
    )
    .map(([id, w]) => ({ id, points: w.dist }))
    .sort((a, b) => a.points - b.points)
    .slice(0, 2);
  return { held, near };
}

// ------------------------------------------------------------ your points

/** An empty tree of the same class, for marking points by hand */
export const emptyTree = (like: TreeSpec): TreeSpec => ({
  title: "Mine",
  version: like.version,
  classId: like.classId,
  ascendancy: like.ascendancy,
  nodes: [],
  sets: {},
  attrs: {},
});

/** Marks points as taken, or as not taken when `lane` is null. Gives back a new tree. */
export function mark(
  spec: TreeSpec,
  ids: number[],
  lane: Lane | null,
): TreeSpec {
  const out: TreeSpec = {
    ...spec,
    nodes: spec.nodes.filter((id) => !ids.includes(id)),
    sets: {},
  };
  for (const n of LANES) {
    const kept = (spec.sets[n] ?? []).filter((id) => !ids.includes(id));
    const own = lane === n ? [...kept, ...ids] : kept;
    if (own.length) out.sets[n] = own;
  }
  if (lane != null) out.nodes.push(...ids);
  return out;
}

/** The point nearest to a spot on the map */
export function nodeAt(
  nodes: TreeNode[],
  x: number,
  y: number,
  within: number,
): TreeNode | null {
  let best: TreeNode | null = null;
  let near = within * within;
  for (const n of nodes) {
    const d = (n.x - x) ** 2 + (n.y - y) ** 2;
    if (d < near) {
      near = d;
      best = n;
    }
  }
  return best;
}
