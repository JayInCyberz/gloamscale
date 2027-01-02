// A whole character for the damage engine from what you read in off the game:
// your gear, jewels and skills. What the game's copy text doesn't hold, the
// passive tree and the supports you didn't name, comes from the build you follow.
import {
  type CharacterInfo,
  type Element,
  type GloamConfig,
  type GuideBuild,
  type SkillInfo,
} from "./config";
import type { EngineOpened } from "@ipc/engine";
import { pieceOf } from "./guide";
import { ownTree, treeAt } from "./own-tree";
import { encodePob, planXml } from "./pob-write";
import { readCharacter } from "./pob";
import { classNow } from "./profiles";
import { gemReach, maxGemLevel } from "./suggest";
import { deals, factsOf } from "./style";
import { classOf, type Needs, type TreeData } from "./tree";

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
  if (!ownTree(cfg) && !cfg.guide) out.push("guide");
  else if (!ownTree(cfg) && !cfg.targetTree?.specs.length) out.push("guide");
  else if (classNow(cfg) && cfg.guide && !ownTree(cfg)) {
    if (guideClass(cfg.guide) !== classNow(cfg)) out.push("class");
  }
  return out;
}
const guideClass = (g: GuideBuild) => g.className;

type Pool = "life" | "shield" | "evasion" | "armour" | "mana" | "spirit";
type Attr = "Str" | "Dex" | "Int";
/** how each number of your panel is written as a mod */
const TUNE: Array<
  [
    stat: Pool | Attr | Element,
    said: string,
    mine: (cfg: GloamConfig) => number | null | undefined,
  ]
> = [
  // first: they move life and evasion
  ["Str", "# to Strength", (c) => c.panelStats?.Str],
  ["Dex", "# to Dexterity", (c) => c.panelStats?.Dex],
  ["Int", "# to Intelligence", (c) => c.panelStats?.Int],
  ["life", "# to maximum Life", (c) => c.panelStats?.Life],
  ["shield", "# to maximum Energy Shield", (c) => c.panelStats?.EnergyShield],
  ["mana", "# to maximum Mana", (c) => c.panelStats?.Mana],
  ["spirit", "# to Spirit", (c) => c.panelStats?.Spirit],
  ["evasion", "# to Evasion Rating", (c) => c.panelStats?.Evasion],
  ["armour", "# to Armour", (c) => c.panelStats?.Armour],
  ["fire", "#% to Fire Resistance", (c) => c.res.fire],
  ["cold", "#% to Cold Resistance", (c) => c.res.cold],
  ["lightning", "#% to Lightning Resistance", (c) => c.res.lightning],
  ["chaos", "#% to Chaos Resistance", (c) => c.res.chaos],
];
type Tuned = (typeof TUNE)[number][0];
/** some only when the engine gave them */
type Maybe = Attr | "mana" | "spirit";
export type Stats = Record<Exclude<Tuned, Maybe>, number> &
  Partial<Record<Maybe, number>>;
export const tuneStats = (o: EngineOpened): Stats => ({
  ...o.stats,
  Str: o.attributes?.Str.have,
  Dex: o.attributes?.Dex.have,
  Int: o.attributes?.Int.have,
});
/** lines that were tried, and the character's numbers with them */
export interface Try {
  add: Partial<Stats>;
  gave: Stats;
}
/**
 * The engine's numbers for the character it was given are not your panel's: the
 * tree is a guide's, and some pieces may not be read in. Lines that close the gap,
 * from what came out without them and with the last ones.
 */
export function tune(
  cfg: GloamConfig,
  bare: Stats,
  /** what was added before, and the numbers that came out */
  tries: Try[] = [],
): { add: Partial<Stats>; lines: string[] } {
  const add: Partial<Stats> = {};
  const lines: string[] = [];
  for (const [stat, said, mine] of TUNE) {
    const want = mine(cfg);
    const now = bare[stat];
    if (want == null || now == null) continue;
    const at = [
      [0, now],
      ...tries.map((t) => [t.add[stat] ?? 0, t.gave[stat] ?? now]),
    ];
    const [had, gave] = at.at(-1)!;
    const [had0, gave0] = at.at(-2) ?? [had, gave];
    // "increased" on the tree raises what is added too
    const each = had === had0 ? 1 : (gave - gave0) / (had - had0);
    const n = Math.round(had + (want - gave) / (each > 0.2 ? each : 1));
    if (!n) continue;
    add[stat] = n;
    lines.push(said.replace("#", n > 0 ? `+${n}` : String(n)));
  }
  return { add, lines };
}
/** you use what you use, whatever attributes the guide's tree gives */
const CARRY =
  "Equipment and Skill Gems have 100% reduced Attribute Requirements";

/** goes up when a version makes it better: yours is made again then */
const RECIPE = 3;
/** All that goes into it but the build you follow: looking at another build
 * must not change who you are */
export function inputsOf(cfg: GloamConfig): string {
  return JSON.stringify([
    RECIPE,
    cfg.level,
    cfg.res,
    cfg.panelStats ?? null,
    cfg.worn.map((w) => [w.slot, w.text]),
    cfg.readSkills ?? [],
    cfg.readJewels ?? [],
    cfg.readCoins ?? [],
    cfg.readBelt ?? [],
    cfg.play.main,
  ]);
}
/** Changes when the character has to be made again, "" while it is up to date */
export function staleSince(cfg: GloamConfig): string {
  const who = cfg.character;
  if (who?.made == null) return "";
  const read = cfg.gearRead;
  if (read && !read.inMade && read.char === cfg.charId) return `${read.at}`;
  if (!who.madeOf) return "";
  const now = inputsOf(cfg);
  // another build is open now: its tree would take the place of yours
  return now !== who.madeOf && who.made === madeBy(cfg) ? now : "";
}
/** whose tree and supports it goes by, "" when the tree is your own */
const madeBy = (cfg: GloamConfig) =>
  ownTree(cfg) ? "" : (cfg.targetTree?.name ?? cfg.guide?.name ?? "");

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
      level:
        s.level ||
        // no higher than your attributes carry, for you do use it
        Math.max(
          1,
          gemReach(
            s.name,
            Math.min(like?.level ?? 20, maxGemLevel(cfg.level)),
            cfg.panelStats ?? {},
          ),
        ),
      supports: s.supports.length ? s.supports : (like?.supports ?? []),
      sets: like?.sets ?? [],
    };
  });
  const target = cfg.targetTree;
  const goal = target && (target.specs[target.pick] ?? target.specs[0]);
  const tree =
    ownTree(cfg) ?? (goal ? treeAt(data, goal, cfg.level, needs) : null);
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
    // the guide's levels and supports are for the engine alone: yours may be
    // others, and a support that is a skill too is no gem you read in
    skills: info.skills.flatMap((s) => {
      const own = cfg.readSkills?.find((r) => r.name === s.name);
      return own ? [{ ...s, level: own.level, supports: own.supports }] : [];
    }),
    stats: { ...cfg.panelStats },
    belt: cfg.readBelt,
    coins: cfg.readCoins,
    code,
    made: madeBy(cfg),
    ...(main && { main: [main] }),
  };
}
