// A whole character for the damage engine from what you read in off the game:
// your gear, jewels and skills. What the game's copy text doesn't hold, the
// passive tree and the supports, comes from the build you follow.
import {
  type CharacterInfo,
  type Element,
  type GloamConfig,
  type GuideBuild,
  type Lane,
  type SkillInfo,
  type TreeSpec,
} from "./config";
import { pieceOf } from "./guide";
import { encodePob, planXml } from "./pob-write";
import { readCharacter } from "./pob";
import { classNow } from "./profiles";
import { maxGemLevel } from "./suggest";
import { deals, factsOf } from "./style";
import {
  classOf,
  countPoints,
  type Needs,
  openTree,
  planTree,
  type TreeData,
} from "./tree";

export type Lack = "weapon" | "skill" | "guide" | "class";
/** What is still missing before a character can be made, the first one first */
export function lacksFor(cfg: GloamConfig): Lack[] {
  const out: Lack[] = [];
  if (!cfg.worn.some((w) => /main hand$/.test(w.slot) && w.text))
    out.push("weapon");
  if (
    !cfg.readSkills?.some((s) => {
      const f = factsOf(s.name);
      return f && deals(f);
    })
  )
    out.push("skill");
  if (!cfg.myTree && !cfg.guide) out.push("guide");
  else if (!cfg.myTree && !cfg.targetTree?.specs.length) out.push("guide");
  else if (classNow(cfg) && cfg.guide && !cfg.myTree) {
    if (guideClass(cfg.guide) !== classNow(cfg)) out.push("class");
  }
  return out;
}
const guideClass = (g: GuideBuild) => g.className;

/** the points everyone has from quests by the end of the campaign */
const QUESTS = 24;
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
  const have = level - 1 + QUESTS;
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

/** how each number of your panel is written as a mod */
const TUNE: Array<
  [
    stat: "life" | "shield" | "evasion" | "armour" | Element,
    said: string,
    mine: (cfg: GloamConfig) => number | null | undefined,
  ]
> = [
  ["life", "# to maximum Life", (c) => c.panelStats?.Life],
  ["shield", "# to maximum Energy Shield", (c) => c.panelStats?.EnergyShield],
  ["evasion", "# to Evasion Rating", (c) => c.panelStats?.Evasion],
  ["armour", "# to Armour", (c) => c.panelStats?.Armour],
  ["fire", "#% to Fire Resistance", (c) => c.res.fire],
  ["cold", "#% to Cold Resistance", (c) => c.res.cold],
  ["lightning", "#% to Lightning Resistance", (c) => c.res.lightning],
  ["chaos", "#% to Chaos Resistance", (c) => c.res.chaos],
];
export type Stats = Record<(typeof TUNE)[number][0], number>;
/**
 * The engine's numbers for the character it was given are not your panel's: the
 * tree is a guide's, and some pieces may not be read in. Lines that close the gap,
 * from what came out without them and with the last ones.
 */
export function tune(
  cfg: GloamConfig,
  bare: Stats,
  last?: { add: Partial<Stats>; gave: Stats },
): { add: Partial<Stats>; lines: string[] } {
  const add: Partial<Stats> = {};
  const lines: string[] = [];
  for (const [stat, said, mine] of TUNE) {
    const want = mine(cfg);
    if (want == null) continue;
    const gap = want - bare[stat];
    const had = last?.add[stat];
    // "increased" on the tree raises what is added too
    const each = had ? (last!.gave[stat] - bare[stat]) / had : 1;
    const n = Math.round(gap / (each > 0.2 ? each : 1));
    if (!n) continue;
    add[stat] = n;
    lines.push(said.replace("#", n > 0 ? `+${n}` : String(n)));
  }
  return { add, lines };
}
/** you use what you use, whatever attributes the guide's tree gives */
const CARRY =
  "Equipment and Skill Gems have 100% reduced Attribute Requirements";

export async function makeCharacter(
  cfg: GloamConfig,
  data: TreeData,
  needs: Needs,
  extra: string[] = [],
): Promise<CharacterInfo> {
  const guide = cfg.guide;
  const sets = guide
    ? [guide.skillSets[guide.skillPick], ...[...guide.skillSets].reverse()]
    : [];
  const theirs = (name: string) =>
    sets.flatMap((s) => s?.skills.filter((x) => x.name === name) ?? [])[0];
  const skills = (cfg.readSkills ?? []).map((s): SkillInfo => {
    const like = theirs(s.name);
    return {
      ...s,
      level: s.level || Math.min(like?.level ?? 20, maxGemLevel(cfg.level)),
      supports: like?.supports ?? [],
      sets: like?.sets ?? [],
    };
  });
  const target = cfg.targetTree;
  const goal = target && (target.specs[target.pick] ?? target.specs[0]);
  const tree =
    cfg.myTree?.spec ?? (goal ? treeAt(data, goal, cfg.level, needs) : null);
  const who = tree && classOf(data, tree);
  const jewels = cfg.readJewels ?? [];
  const sockets =
    tree?.nodes.filter((id) => data.nodes.get(id)?.kind === "j") ?? [];
  const main = cfg.play.main ?? undefined;
  const xml = await planXml({
    level: cfg.level,
    tree,
    extra: [CARRY, ...(cfg.readCoins ?? []).flat(), ...extra],
    guide: {
      name: "",
      importedAt: 0,
      className: who?.name ?? classNow(cfg),
      ascendancy: who?.ascendancy ?? "",
      skillSets: [{ title: "", skills, main: main ? [main] : [] }],
      skillPick: 0,
      gearSets: [
        {
          title: "",
          unread: [],
          gear: cfg.worn.flatMap((w) =>
            w.text ? [{ ...pieceOf(w), text: w.text }] : [],
          ),
        },
      ],
      gearPick: 0,
      done: [],
    },
    jewels: jewels.slice(0, sockets.length).map((j, i) => ({
      node: sockets[i],
      text: [
        `Rarity: ${j.rarity.toUpperCase()}`,
        j.name,
        ...(j.name === j.base ? [] : [j.base]),
        "Implicits: 0",
        ...j.lines,
      ].join("\n"),
    })),
  });
  const code = await encodePob(xml);
  const { info } = await readCharacter(code);
  delete info.bonuses;
  delete info.penalty;
  return {
    ...info,
    // the guide's supports are for the engine alone: you may not have them
    skills: info.skills.map((s) => ({ ...s, supports: [] })),
    stats: { ...cfg.panelStats },
    belt: cfg.readBelt,
    coins: cfg.readCoins,
    code,
    made: cfg.myTree ? "" : (target?.name ?? guide?.name ?? ""),
    ...(main && { main: [main] }),
  };
}
