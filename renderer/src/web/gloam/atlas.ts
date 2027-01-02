// Which atlas points to take next for the farm you run. The tree comes from the
// game's own data (tools/make-atlas.py), the order from guides read on
// 29 December 2026. Where no guide ranks a point, the nearest big one comes first.
// No Vue here, so the plan can be tested alone.
import { ageDays, Source } from "./farms";

export const TREES = {
  main: "Main tree",
  abyss: "Abyss",
  breach: "Breach",
  delirium: "Delirium",
  expedition: "Expedition",
  ritual: "Ritual",
  temple: "Temple",
} as const;
export type TreeId = keyof typeof TREES;

export interface AtlasNode {
  i: number;
  n: string;
  x: number;
  y: number;
  /** what it does */
  s?: string[];
  /** s start, f free, n big, o one with a choice, nothing for a small one */
  k?: "s" | "f" | "n" | "o";
  /** the choices */
  o?: Array<{ n: string; s: string }>;
}
export interface RawAtlas {
  version: string;
  date: string;
  trees: Record<TreeId, { nodes: AtlasNode[]; edges: Array<[number, number]> }>;
}
export interface AtlasTree {
  id: TreeId;
  start: number;
  nodes: Map<number, AtlasNode>;
  edges: Array<[number, number]>;
  near: Map<number, number[]>;
  byName: Map<string, AtlasNode>;
  /** how many points it takes */
  size: number;
}
export type Atlas = Record<TreeId, AtlasTree> & {
  version: string;
  date: string;
};

/** a free one costs no point and opens nothing */
const costs = (n: AtlasNode) => n.k !== "s" && n.k !== "f";

/** Lines GGG switched off without a new tree: their hotfix notes, last read up
 * to 1.0.1 hotfix 10 (2 January 2027). Take one out once it is back */
export const SWITCHED_OFF: Array<{
  node: string;
  line: RegExp;
  since: string;
}> = [
  {
    node: "Secrets of the Ancients",
    line: /allows placement of an additional Restricted Room/,
    since: "25 December 2026",
  },
];
function asItIs(n: AtlasNode): AtlasNode {
  const off = SWITCHED_OFF.find((o) => o.node === n.n);
  if (!off || !n.s) return n;
  return {
    ...n,
    s: n.s.map((l) =>
      off.line.test(l) ? `${l} (switched off by GGG since ${off.since})` : l,
    ),
  };
}

export function openAtlas(raw: RawAtlas): Atlas {
  const out = { version: raw.version, date: raw.date } as Atlas;
  for (const id of Object.keys(TREES) as TreeId[]) {
    const { edges } = raw.trees[id];
    const nodes = raw.trees[id].nodes.map(asItIs);
    const near = new Map<number, number[]>(nodes.map((n) => [n.i, []]));
    for (const [a, b] of edges) {
      near.get(a)!.push(b);
      near.get(b)!.push(a);
    }
    out[id] = {
      id,
      start: nodes.find((n) => n.k === "s")!.i,
      nodes: new Map(nodes.map((n) => [n.i, n])),
      edges,
      near,
      byName: new Map(nodes.filter((n) => n.k).map((n) => [n.n, n])),
      size: nodes.filter(costs).length,
    };
  }
  return out;
}

// ------------------------------------------------------------------ guides
export const ATLAS_SOURCES = {
  raiddex: {
    name: "Raiddex, atlas tree",
    url: "https://raiddex.com/en/path-of-exile-2/guides/atlas-passive-tree",
    date: "2026-12-26",
  },
  metabot: {
    name: "MetaBot, atlas",
    url: "https://metabot.gg/en/path-of-exile-2/guides/atlas-guide",
    date: "2026-12-22",
  },
  essence: {
    name: "Farm of Exile, essences",
    url: "https://farmofexile.com/poe2/article/essence-farming-while-progressing-the-atlas",
    date: "2026-12-29",
  },
  expedition: {
    name: "RaidRelay, Grand Expedition",
    url: "https://raidrelay.com/poe-2-grand-expedition-farming",
    date: "2026-12-27",
  },
  juiced: {
    name: "Farm of Exile, Grand Expedition",
    url: "https://farmofexile.com/poe2/article/juiced-grand-expedition-farm",
    date: "2026-12-29",
  },
  abyss: {
    name: "Guides Factory, Abyss",
    url: "https://guides-factory.com/guides/poe2-abyss-farming-guide",
    date: "2026-12-26",
  },
  breach: {
    name: "ConquestCapped, Breach",
    url: "https://conquestcapped.com/guides/path-of-exile-2/breach-farming/",
    date: "2026-12-27",
  },
  hives: {
    name: "Farm of Exile, Breach hives",
    url: "https://farmofexile.com/poe2/article/breach-hive-farm",
    date: "2026-12-29",
  },
  ritual: {
    name: "ConquestCapped, Ritual",
    url: "https://conquestcapped.com/guides/path-of-exile-2/ritual-farming/",
    date: "2026-12-27",
  },
} satisfies Record<string, Source>;
export type AtlasSource = keyof typeof ATLAS_SOURCES;
export const atlasStale = (now = Date.now()) =>
  Math.min(...Object.values(ATLAS_SOURCES).map((s) => ageDays(s.date, now))) >
  21;

/** Raiddex's order, with its reasons shortened */
const CORE = [
  "Eons of Contamination",
  "Eons of Domination",
  "Adaptive Biology",
  "Eons of Escalation",
  "Healing the Land", // the shorter way round, which gives Raiddex's point counts
  "Environment of the Exceptional",
  "Mutating Monsters",
  "Matriarch's Power",
  "Divine Power",
];
const CORE_PICKS: Record<string, string> = {
  "The Journey Ahead": "Rarity",
  "Evolving Throngs": "Swarm",
  "Nemesis Rising": "Rarity",
  "Armaments of Evil": "Desecration",
};

export interface TreePlan {
  goals: string[];
  /** worth the least, by the guide */
  last?: string[];
  picks?: Record<string, string>;
  sources: AtlasSource[];
}
interface FarmPlan {
  /** the farm's own tree; without one only the main tree counts */
  tree?: TreeId;
  main: TreePlan;
  own?: TreePlan;
  note?: string;
}
const core: TreePlan = { goals: CORE, sources: ["raiddex"] };

const LAST_ABYSS = ["Ghastly Relics", "Close to the Surface"];
const BREACH: TreePlan = {
  goals: [
    "Moment of Risk",
    "Shape the Chains",
    "Breeding Program",
    "Tear Open the Rift",
    "Diverse Control",
    "Growing Wealth",
    "Reactive Hiveseeding",
    "Reality Wound",
  ],
  last: [
    "Flesh Flower",
    "Essence Transference",
    "Swelling Hives",
    "Provoke the Swarm",
    "Sole Purpose",
    "Study the Chains",
    "Frantic Invasion",
  ],
  picks: {
    "Shape the Chains": "Empower Rares",
    "Breeding Program": "Lavish Fruit",
    "Tear Open the Rift": "Major Breach",
  },
  sources: ["breach", "metabot"],
};
const RITUAL: TreePlan = {
  goals: [
    "Reborn in Shadow",
    "Bring Forth the Unseen",
    "Royal Tithe",
    "Hour of the Nameless",
    "Ongoing Chants",
    "Umbral Gathering",
    "Tempting Offers",
    "Traveller's Woe",
    "Spreading Darkness",
    "Mysterious Rites",
    "Invigorated Sacrifices",
    "Prayer and Pledge",
    "Patient Devotion",
    "Magnanimous Offerings",
    "From the Mists",
    "Between Two Worlds",
    "Ancient Enmities",
  ],
  last: ["Royal Lenience"],
  picks: {
    "Traveller's Woe": "Tainted",
    "Invigorated Sacrifices": "Repetition",
  },
  sources: ["ritual"],
};

/** by the farm ids of farms.ts */
export const FARM_PLANS: Record<string, FarmPlan> = {
  "essence": {
    main: {
      goals: [
        "Edict's Aftermath",
        "Eons of Escalation",
        "Overlord's Domain",
        "The Chosen Path",
        ...CORE,
        "Essence Dowsing",
        "Crystalline Patterns",
        "Desert Adept",
        "Intensifying Energies",
      ],
      picks: {
        "Overlord's Domain": "Essence",
        "The Chosen Path": "Essences",
        "Essence Dowsing": "Ruin",
        "Crystalline Patterns": "Battle",
        "Heart of Corruption": "Essences",
      },
      sources: ["essence", "raiddex"],
    },
    note: "Overlord's Domain is the point its guide calls key. Its other essence points come from their text, not from a ranking.",
  },
  "expedition-chests": {
    tree: "expedition",
    main: {
      goals: [...CORE, "Water Mastery"],
      picks: { "Water Mastery": "Currency" },
      sources: ["raiddex", "expedition"],
    },
    own: {
      goals: [
        "Steady Development",
        "Expanding Territory",
        "Double or Nothing",
        "The Quest Continues",
        "Strategic Advantage",
        "Cultivate the Sea",
      ],
      last: ["Calculated Investment", "Gaining Traction", "Feeling Lucky?"],
      picks: {
        "Steady Development": "Explosives",
        "Expanding Territory": "Expeditions",
        "Double or Nothing": "Nothing",
        "Strategic Advantage": "Speed",
        "Cultivate the Sea": "Water",
      },
      sources: ["expedition", "metabot"],
    },
    note: "Half the Expedition tree is enough for chest runs, its guide says.",
  },
  "trial": {
    main: core,
    note: "No atlas point helps the Trial of Chaos, so this is the general order for maps.",
  },
  "warlords": {
    main: core,
    note: "No atlas point helps battles, castles or Supplies, so this is the general order for maps.",
  },
  "abyss-depths": {
    tree: "abyss",
    main: core,
    own: {
      goals: [
        "From Below",
        "Dark Depths",
        "Balance of Power",
        "Vile Treasures",
        "Lord of the Pit",
        "Sprawling Rupture",
        "Unholy Influence",
        "Abyssal Ire",
      ],
      last: ["Strange Aversions", ...LAST_ABYSS],
      picks: {
        "Balance of Power": "Amanamu",
        "Vile Treasures": "Omens",
        "Lord of the Pit": "Agitation",
      },
      sources: ["abyss", "metabot"],
    },
  },
  "abyss-chests": {
    tree: "abyss",
    main: {
      goals: [...CORE, "Water Mastery"],
      picks: { "Water Mastery": "Currency" },
      sources: ["raiddex", "abyss"],
    },
    own: {
      goals: [
        "From Below",
        "Dark Depths",
        "Strange Aversions",
        "Balance of Power",
        "Vile Treasures",
        "Lord of the Pit",
        "Sprawling Rupture",
      ],
      last: LAST_ABYSS,
      picks: {
        "Balance of Power": "Ulaman",
        "Vile Treasures": "Omens",
        "Lord of the Pit": "Agitation",
      },
      sources: ["abyss", "metabot"],
    },
  },
  "breach": {
    tree: "breach",
    main: {
      goals: [...CORE, "Civil Turmoil", "Grass Mastery"],
      picks: {
        "The Journey Ahead": "Effectiveness",
        "Nemesis Rising": "Effectiveness",
        "Grass Mastery": "Effectiveness",
      },
      sources: ["raiddex", "breach", "hives"],
    },
    own: BREACH,
    note: "If rare monsters get too dangerous, switch The Journey Ahead and Nemesis Rising to Rarity.",
  },
  "ritual": {
    tree: "ritual",
    main: core,
    own: RITUAL,
    note: "Repetition suits weaker builds. Try Contrition once your resistances are capped.",
  },
  "expedition-full": {
    tree: "expedition",
    main: {
      goals: [...CORE, "Grass Mastery"],
      picks: { "Grass Mastery": "Effectiveness" },
      sources: ["raiddex", "juiced"],
    },
    own: {
      goals: [
        "Steady Development",
        "Expanding Territory",
        "Double or Nothing",
        "Gaining Traction",
        "The Quest Continues",
        "Calculated Investment",
        "Strategic Advantage",
        "Cultivate the Sea",
      ],
      last: ["Feeling Lucky?"],
      picks: {
        "Steady Development": "Remnants",
        "Expanding Territory": "Remnants",
        "Double or Nothing": "Double",
        "Calculated Investment": "Quantity",
        "Strategic Advantage": "Speed",
        "Cultivate the Sea": "Forest",
      },
      sources: ["expedition", "metabot"],
    },
  },
};

FARM_PLANS["breach-cities"] = {
  ...FARM_PLANS.breach,
  note: "The one who logged it takes the chance for Lavish Wombgifts on the Breach tree, and Jado as atlas master with Unexpected Missions and Partial Translations.",
};

/** trees that belong to no farm in the list, or not to the one you run */
const OTHER: Partial<Record<TreeId, TreePlan>> = {
  main: core,
  breach: BREACH,
  ritual: RITUAL,
  abyss: FARM_PLANS["abyss-depths"].own,
  expedition: FARM_PLANS["expedition-chests"].own,
  delirium: {
    goals: ["The mirrors... the mirrors!", "I know your childhood fears..."],
    last: ["Recurring Nightmares", "I'm not alone anymore!"],
    sources: ["metabot"],
  },
  temple: {
    goals: ["Stolen Authority"],
    last: ["Loyal Gatekeepers"],
    sources: ["metabot"],
  },
};

export function planFor(farm: string, tree: TreeId): TreePlan {
  const f = FARM_PLANS[farm];
  if (f && tree === "main") return f.main;
  if (f?.own && f.tree === tree) return f.own;
  return OTHER[tree]!;
}

/** Guides Factory names what keeps a point shut until then */
const BURNING = "Opens after the Burning Monolith";
const NORTH = "Opens after the Northern Abyssal Wounds";
const SOUTH = "Opens after the Southern Abyssal Wounds";
export const LOCKS: Record<string, string> = {
  "Forest Mastery": BURNING,
  "Swamp Mastery": BURNING,
  "Desert Mastery": BURNING,
  "Grass Mastery": BURNING,
  "Water Mastery": BURNING,
  "Mountain Mastery": BURNING,
  "Divine Power": "Opens after the Arbiter of Divinity",
  "Stir the Swarm": SOUTH,
  "Endless War": SOUTH,
  "Unholy Influence": NORTH,
  "Dark Bloodlines": NORTH,
  "Shadow of Undeath": NORTH,
  "Blessing of the Source": NORTH,
  "Armaments of Evil": NORTH,
};

/** Choices that don't make monsters stronger, for as long as your resistances
 * are low. All of them can be changed any time. This app's rule of thumb. */
const SAFER: Record<string, string> = {
  "The Journey Ahead": "Rarity",
  "Nemesis Rising": "Rarity",
  "Grass Mastery": "Greater Currency",
  "Shape the Chains": "Grow Quantity",
  "Lord of the Pit": "Extension",
  "Double or Nothing": "Nothing",
  "Invigorated Sacrifices": "Repetition",
};
export function pickFor(plan: TreePlan, node: AtlasNode, frail = false) {
  const guide = plan.picks?.[node.n] ?? CORE_PICKS[node.n];
  const name = (frail && guide && SAFER[node.n]) || guide;
  return node.o?.find((o) => o.n === name) ?? null;
}

// -------------------------------------------------------------------- plan
export interface AtlasStep {
  node: AtlasNode;
  /** the point it leads to, itself when it is the goal */
  goal: AtlasNode;
  /** a guide names the goal */
  named: boolean;
}

/** the cheapest way from what you have; a tie goes to the points wanted later */
export function pathTo(
  tree: AtlasTree,
  have: Set<number>,
  goal: number,
  wanted: Map<string, number> = new Map(),
  shut: Set<number> = new Set(),
): number[] | null {
  const from = new Map<number, number | null>();
  const cost = new Map<number, number>();
  const todo = new Set<number>();
  for (const id of [tree.start, ...have]) {
    cost.set(id, 0);
    from.set(id, null);
    todo.add(id);
  }
  while (todo.size) {
    let at = -1;
    for (const id of todo) {
      if (at < 0 || cost.get(id)! < cost.get(at)!) at = id;
    }
    todo.delete(at);
    if (at === goal) break;
    for (const id of tree.near.get(at)!) {
      const n = tree.nodes.get(id)!;
      if (!costs(n) || shut.has(id)) continue;
      const c = cost.get(at)! + 1 - (wanted.get(n.n) ?? (n.k ? 0.001 : 0));
      if (c < (cost.get(id) ?? Infinity) - 1e-9) {
        cost.set(id, c);
        from.set(id, at);
        todo.add(id);
      }
    }
  }
  if (!from.has(goal)) return null;
  const out: number[] = [];
  for (let id = goal; from.get(id) != null; id = from.get(id)!) out.unshift(id);
  return out;
}

/** every point you still lack, in the order to take them */
export function planAtlas(
  tree: AtlasTree,
  taken: Iterable<number>,
  plan: TreePlan,
  /** points you say are still locked */
  shut: Set<number> = new Set(),
): AtlasStep[] {
  const have = keepLinked(tree, taken);
  const out: AtlasStep[] = [];
  /** between two equal ways, prefer the one through or past what comes later */
  const later = () => {
    const wanted = new Map<string, number>();
    plan.goals.forEach((name, i) => {
      const goal = tree.byName.get(name)!.i;
      if (have.has(goal)) return;
      wanted.set(name, 0.02 - 0.015 * (i / plan.goals.length));
      for (const id of tree.near.get(goal)!) {
        const { n } = tree.nodes.get(id)!;
        if (!wanted.has(n)) wanted.set(n, 0.003);
      }
    });
    return wanted;
  };
  const add = (goal: number, named: boolean) => {
    const path = pathTo(tree, have, goal, later(), shut);
    for (const id of path ?? []) {
      have.add(id);
      out.push({
        node: tree.nodes.get(id)!,
        goal: tree.nodes.get(goal)!,
        named,
      });
    }
  };
  for (const name of plan.goals) {
    const id = tree.byName.get(name)!.i;
    if (!have.has(id) && !shut.has(id)) add(id, true);
  }
  // no guide ranks the rest: big points before small ones, the nearest first
  const last = new Set(plan.last);
  const rank = (n: AtlasNode) => (last.has(n.n) ? 1 : n.k ? 0 : 2);
  for (;;) {
    let best: { id: number; score: number } | null = null;
    for (const n of tree.nodes.values()) {
      if (!costs(n) || have.has(n.i) || shut.has(n.i)) continue;
      const path = pathTo(tree, have, n.i, undefined, shut);
      if (!path) continue;
      const score = rank(n) * 100 + path.length;
      if (!best || score < best.score) best = { id: n.i, score };
    }
    if (!best) return out;
    add(best.id, last.has(tree.nodes.get(best.id)!.n));
  }
}

/** marking a point marks the way to it, since the game needs it too */
export function take(tree: AtlasTree, taken: number[], id: number): number[] {
  const path = pathTo(tree, keepLinked(tree, taken), id);
  return path ? [...new Set([...taken, ...path])] : taken;
}
/** taking a mark off also drops what hung on it */
export function untake(tree: AtlasTree, taken: number[], id: number) {
  const left = keepLinked(
    tree,
    taken.filter((x) => x !== id),
  );
  return taken.filter((x) => left.has(x) || !tree.nodes.has(x));
}
/** the points of this tree that hang together with its start */
export function keepLinked(tree: AtlasTree, taken: Iterable<number>) {
  const all = new Set(taken);
  const out = new Set<number>();
  const todo = [tree.start];
  for (const at of todo) {
    for (const id of tree.near.get(at)!) {
      if (all.has(id) && !out.has(id) && costs(tree.nodes.get(id)!)) {
        out.add(id);
        todo.push(id);
      }
    }
  }
  return out;
}
