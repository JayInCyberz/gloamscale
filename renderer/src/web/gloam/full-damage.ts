// The damage of your whole build, as Path of Building works it out: tree, gems,
// supports, jewels, gear, ailments and minions. The engine runs in the app
// (main/src/pob) and answers a moment later, so what is asked here gives nothing
// at first, and the page updates by itself once the answer is in. Until then, or
// when a build can't be worked out, the estimates in gains.ts stand in.
import { MADE_FOR, TREE_NOW } from "@ipc/engine";
import { reactive, shallowReactive } from "vue";
import type {
  AskSkill,
  DamageAnswer,
  DamageAsk,
  Enemy,
  EngineBuild,
  EngineOpened,
  EngineBuff,
  EngineWithout,
  EngineLack,
  EngineOther,
  EnginePiece,
  EngineSkill,
  EngineSupport,
  GemSwap,
  BaseSwap,
  CatalystSwap,
  RuneSwap,
  PointSwap,
  SkillAsk,
  EngineChange,
  EngineVitals,
  VitalTry,
} from "@ipc/engine";
import { statsNow } from "./char-sheet";
import type { CharacterInfo, GloamConfig, TreeSpec } from "./config";
import type { Gain, Me } from "./gains";
import type { GemGains } from "./gems";
import { keeps, noCatch } from "./support-catch";
import { ownTree } from "./own-tree";
import { lanesOf } from "./tree";
import { mainSkill, playOf, setStrongest, styleOf } from "./style";

export const ENEMIES: Array<[Enemy, string]> = [
  ["None", "Normal monsters"],
  ["Boss", "Map bosses"],
  ["Pinnacle", "Pinnacle bosses"],
];
/** What you picked under Your damage; else what you meet most at your level */
export const enemyOf = (
  cfg: Pick<GloamConfig, "play" | "level" | "character">,
): Enemy =>
  playOf(cfg as GloamConfig).enemy ??
  ((cfg.character?.level ?? cfg.level) < 85 ? "Boss" : "Pinnacle");

/** null when the character was read in before the app kept the code */
export function buildOf(cfg: GloamConfig): EngineBuild | null {
  const code = cfg.character?.code;
  if (!code) return null;
  // a few points marked are no tree beside the guide's it was made with
  const tree = cfg.character?.made != null ? ownTree(cfg) : cfg.myTree?.spec;
  return {
    code,
    // only what you put on after the import carries its text
    worn: [
      ...cfg.worn.flatMap((w) =>
        w.text ? [{ slot: w.slot, text: w.text }] : [],
      ),
      ...(cfg.character?.geared ?? [])
        .filter((slot) => !cfg.worn.some((w) => w.slot === slot))
        .map((slot) => ({ slot, text: null })),
    ],
    enemy: enemyOf(cfg),
    ...(playOf(cfg).states?.length && { states: playOf(cfg).states }),
    ...(playOf(cfg).shades != null && { shades: playOf(cfg).shades }),
    // the points you marked as taken since then count too
    ...(tree?.nodes.length && {
      tree: pointsOf(tree),
      class: tree.classId,
    }),
  };
}
const pointsOf = (spec: TreeSpec): Array<[number, number]> =>
  [...lanesOf(spec)].sort((a, b) => a[0] - b[0]);

/** What one or more of them does a second, with the number of minions you said */
export function minionsOf(s: EngineSkill, cfg: GloamConfig): number {
  if (!s.minion) return 0;
  return playOf(cfg).minions?.[nameOf(s)] ?? Math.max(1, s.count);
}
export const totalOf = (s: EngineSkill, cfg: GloamConfig) =>
  s.own + s.minion * minionsOf(s, cfg);
/** "Skeletal Sniper", not "Skeletal Sniper Minion" */
export const nameOf = (s: EngineSkill) => s.name.replace(/ Minion$/, "");

const perSecond = (s: EngineSkill) => s.own + s.minion * Math.max(1, s.count);
const strongestOf = (list: EngineSkill[], total = perSecond) =>
  list
    .filter((s) => total(s) > 0)
    // what a single use does can't be compared with damage a second
    .sort(
      (a, b) =>
        Number(a.once ?? false) - Number(b.once ?? false) ||
        total(b) - total(a),
    )[0] ?? null;

/**
 * The skill to go by; `set` 2: the best one you use with the other weapons. When
 * none is kept for those, your main one, as it does with them in hand.
 */
export function pickSkill(
  skills: EngineSkill[],
  cfg: GloamConfig,
  set?: number,
): EngineSkill | null {
  const best = (list: EngineSkill[]) =>
    strongestOf(list, (s) => totalOf(s, cfg));
  // when nobody said which one it is, the strongest is a better guess
  const main =
    playOf(cfg).main || cfg.character?.main?.length ? mainSkill(cfg) : null;
  return (
    ((set && best(skills.filter((s) => s.set === set))) ||
      best(skills.filter((s) => nameOf(s) === main))) ??
    best(skills.filter((s) => s.gem === main)) ??
    best(skills)
  );
}

/** so far ahead that the advice should rather go by it */
const AHEAD = 1.5;
/**
 * A skill of yours that does far more than the one the app goes by; nothing once
 * you chose yourself. What one use does can't be held against damage a second.
 */
export function strongerThan(
  skill: EngineSkill,
  others: EngineSkill[],
  cfg: GloamConfig,
): { skill: EngineSkill; times: number } | null {
  if (skill.once || playOf(cfg).main) return null;
  const best = strongestOf(
    others.filter((s) => !s.once && s.set === skill.set),
    (s) => totalOf(s, cfg),
  );
  const mine = totalOf(skill, cfg);
  if (!best || mine <= 0) return null;
  const times = totalOf(best, cfg) / mine;
  return times >= AHEAD ? { skill: best, times } : null;
}

// ------------------------------------------------------------ the answers

interface Asked {
  build: EngineBuild;
  key: string;
}
type Job = {
  key: string;
  base: Asked;
  skill: EngineSkill;
  minions: number;
  /** with the second weapons */
  second?: boolean;
  kind: SkillAsk["do"];
  /** what is asked, one of the kind's list */
  what: SkillAsk["list"][number];
};
type Known =
  | number
  | null
  | string[]
  | EngineSupport[]
  | EngineOther
  | EngineBuff
  | EngineWithout
  | EngineLack[]
  | EngineVitals;

/** by build: what its skills do */
const builds = shallowReactive(new Map<string, EngineOpened>());
/** by question; null when it can't be worked out */
const answers = shallowReactive(new Map<string, Known>());
export const engine = reactive({ busy: false, error: "" });

/** a long code makes a long key, and it is looked up often */
const short = new Map<string, string>();
function hash(text: string) {
  let h = short.get(text);
  if (!h) {
    let [a, b] = [0x811c9dc5, 5381];
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193);
      b = (Math.imul(b, 33) + c) | 0;
    }
    h = `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length}`;
    if (short.size > 500) short.clear();
    short.set(text, h);
  }
  return h;
}

/** what a failed build waits before it is tried again */
const AGAIN = 60_000;
/** so that a change to the settings doesn't wait behind a long list */
const AT_ONCE = 8;
/** with a long list still to go: the page looks at every answer, which takes as
 * long as the answer itself */
const AT_MOST = 32;
/** the run that counts what kills you counts the damage too, and keeps it */
const GUARDS = /guard$/i;
/** answers kept; past this the oldest go */
const KEPT = 6000;
const failed = new Map<string, number>();
/** the latest state of you, and of the build on the planner beside you */
const wanted: Record<"you" | "plan", Asked | null> = { you: null, plan: null };
const latest = () => [wanted.you, wanted.plan].filter((w) => w != null);
const want = (cfg: GloamConfig, base: Asked) => {
  wanted[cfg.character?.planned ? "plan" : "you"] = base;
};
let jobs: Job[] = [];
const queued = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

type Send = (a: DamageAsk) => Promise<DamageAnswer>;
let send: Send = async (a) => {
  const res = await fetch("/damage", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
    body: JSON.stringify(a),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as DamageAnswer;
};
/** for the tests */
export function setSend(s: Send) {
  send = s;
  builds.clear();
  answers.clear();
  failed.clear();
  jobs = [];
  queued.clear();
  wanted.you = wanted.plan = null;
}

function soon() {
  timer ??= setTimeout(work, 30);
}
/** an answer is on its way, or is about to be asked for */
export const working = () => engine.busy || timer != null;
async function work() {
  engine.busy = true;
  try {
    const next = () => latest().find((w) => !builds.has(w.key));
    while (jobs.length || next()) {
      // an older state of the build is of no use any more
      const keys = latest().map((w) => w.key);
      if (keys.length) {
        const old = (j: Job) => !keys.includes(j.base.key);
        for (const j of jobs) if (old(j)) queued.delete(j.key);
        jobs = jobs.filter((j) => !old(j));
      }
      // going through every support takes seconds a skill, all else far less,
      // so it goes last and a part at a time
      const first =
        jobs.find((j) => GUARDS.test(j.kind)) ??
        jobs.find((j) => j.kind !== "supports") ??
        jobs[0];
      const base = first?.base ?? next();
      if (!base) break;
      const same = (j: Job) =>
        j.base.key === first.base.key &&
        j.skill === first.skill &&
        j.second === first.second &&
        j.kind === first.kind;
      const many = jobs.length > 3 * AT_ONCE ? AT_MOST : AT_ONCE;
      const now = first
        ? jobs.filter(same).slice(0, first.kind === "supports" ? 1 : many)
        : [];
      jobs = jobs.filter((j) => !now.includes(j));
      let said: DamageAnswer;
      try {
        said = await send({
          build: base.build,
          ...(first && {
            ask: {
              do: first.kind,
              group: first.skill.group,
              active: first.skill.active,
              minions: Math.max(1, first.minions),
              ...(first.second && { set: 2 }),
              list: now.map((j) => j.what),
            } as AskSkill,
          }),
        });
      } catch (e) {
        said = { ok: false, error: (e as Error).message };
      }
      for (const j of now) queued.delete(j.key);
      if (!said.ok) {
        failed.set(base.key, Date.now());
        engine.error = said.error;
        const its = (j: Job) => j.base.key === base.key;
        for (const j of jobs) if (its(j)) queued.delete(j.key);
        jobs = jobs.filter((j) => !its(j));
        for (const who of ["you", "plan"] as const)
          if (wanted[who]?.key === base.key) wanted[who] = null;
        continue;
      }
      engine.error = "";
      builds.set(base.key, said.opened);
      const top = strongestOf(said.opened.skills);
      if (top) {
        const does: Record<string, number> = {};
        for (const s of said.opened.skills) {
          const gem = s.gem ?? nameOf(s);
          if (!s.once) does[gem] = Math.max(does[gem] ?? 0, perSecond(s));
        }
        setStrongest(base.build.code, top.gem ?? nameOf(top), does);
      }
      const out = said.said ?? [];
      now.forEach((j, i) => {
        const n = out[i];
        answers.set(j.key, n === false || n === undefined ? null : n);
      });
      if (answers.size > KEPT) {
        const old = [...answers.keys()].slice(0, answers.size - KEPT);
        for (const k of old) answers.delete(k);
      }
      if (builds.size > 6) builds.delete(builds.keys().next().value!);
    }
  } finally {
    engine.busy = false;
    timer = null;
  }
}

const keyOf = (build: EngineBuild) =>
  [
    hash(build.code),
    build.enemy,
    build.shades ?? "",
    (build.states ?? []).join(),
    ...build.worn.map((w) => `${w.slot}=${hash(w.text ?? "")}`),
    build.tree ? hash(build.tree.join(";")) : "",
  ].join("|");

function openedOf(
  cfg: GloamConfig,
): { base: Asked; opened?: EngineOpened } | null {
  const build = buildOf(cfg);
  if (!build) return null;
  const key = keyOf(build);
  const base = { build, key };
  const opened = builds.get(key);
  if (!opened && Date.now() - (failed.get(key) ?? 0) > AGAIN) {
    want(cfg, base);
    soon();
  }
  return { base, opened };
}

function ask(cfg: GloamConfig, job: Job): Known | undefined {
  const known = answers.get(job.key);
  if (
    known === undefined &&
    !queued.has(job.key) &&
    Date.now() - (failed.get(job.base.key) ?? 0) > AGAIN
  ) {
    queued.add(job.key);
    jobs.push(job);
    want(cfg, job.base);
    soon();
  }
  return known;
}

// ------------------------------------------------------------ to ask from pages

/** Every skill of yours and what it does, undefined while it is worked out */
export const skillsOf = (cfg: GloamConfig) => openedOf(cfg)?.opened;

/** Why there are no numbers, once engine.error is set */
export const sayTrouble = () =>
  engine.error.startsWith(MADE_FOR)
    ? `This build was made for patch ${engine.error.slice(MADE_FOR.length)}. The passive tree has changed since, so it can't be worked out. Read in one made for ${TREE_NOW.replace("_", ".")}.`
    : "This build could not be worked out. It is tried again in a minute.";

/** What the engine makes of a character before it is yours; null when it can't */
export async function tryOn(
  cfg: GloamConfig,
  character: CharacterInfo,
): Promise<EngineOpened | null> {
  const build = buildOf({ ...cfg, character });
  if (!build) return null;
  const said = await send({ build }).catch(() => null);
  return said?.ok ? said.opened : null;
}

/**
 * What you have of each attribute and need, once the engine has been asked about
 * anything. It isn't started for this: that takes a few seconds and memory.
 */
export const attributesOf = (cfg: GloamConfig) => {
  const build = buildOf(cfg);
  return build ? builds.get(keyOf(build))?.attributes : undefined;
};

/** What a rune in an empty socket, or a gem at another level, adds to your damage.
 * Waits like attributesOf. */
export const addsOf = (cfg: GloamConfig) => {
  const main = () =>
    attributesOf(cfg) && pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  return {
    rune(slot: string, rune: string) {
      const skill = main();
      if (!skill) return undefined;
      const what = { slot, rune };
      return num(about(cfg, skill, { kind: "runes", what }, `${slot}=${rune}`));
    },
    line(text: string) {
      const skill = main();
      return skill ? num(lineAdds(cfg, skill, text)) : undefined;
    },
    level(gem: string, level: number) {
      const skill = main();
      const its = skill && skillOf(cfg, gem);
      if (!its) return undefined;
      return gemAdds(cfg, skill, { group: its.group, on: gem, level });
    },
  };
};

/** One question about a skill of yours. undefined: not yet; null: can't be said */
function about(
  cfg: GloamConfig,
  skill: EngineSkill,
  q: Pick<Job, "kind" | "what" | "second">,
  /** what tells it from the other questions */
  id: string,
) {
  const at = openedOf(cfg);
  if (!at?.opened) return undefined;
  const minions = minionsOf(skill, cfg);
  const key = `${at.base.key}|${skill.group}.${skill.active}x${minions}${q.second ? "II" : ""}|${q.kind} ${id}`;
  return ask(cfg, { key, base: at.base, skill, minions, ...q });
}

export type Full = (pieces: EnginePiece[], set?: 1 | 2) => number | undefined;

/**
 * How much more damage your build does with these pieces on, 0.1 = 10% more;
 * "guard": how much more it takes to kill you, armour, evasion and block included.
 * undefined: not known, or not yet. For the second weapon set it goes by the best
 * skill you use with that one.
 */
export function fullOf(
  cfg: GloamConfig,
  kind: "compare" | "guard" = "compare",
): Full {
  return (pieces, set) => num(triedOn(cfg, pieces, kind, set));
}
/** The same, with null where the engine can't say and undefined while it works */
export function triedOn(
  cfg: GloamConfig,
  pieces: EnginePiece[],
  kind: "compare" | "guard" = "compare",
  set?: 1 | 2,
): number | null | undefined {
  const skills = skillsOf(cfg)?.skills;
  if (!skills) return undefined;
  const second = set
    ? set === 2
    : pieces.every((p) => p.slot.startsWith("Set II "));
  const skill = pickSkill(skills, cfg, second ? 2 : undefined);
  return skill ? triedFor(cfg, skill, pieces, kind, second) : undefined;
}
function triedFor(
  cfg: GloamConfig,
  skill: EngineSkill,
  pieces: EnginePiece[],
  kind: "compare" | "guard",
  second: boolean,
) {
  const id = pieces
    .map((p) => `${p.slot}=${hash(p.text ?? "")}${p.runes ? "r" : ""}`)
    .join("|");
  return about(cfg, skill, { kind, what: pieces, second }, id) as
    number | null | undefined;
}
/** from this share of your main skill's damage another one counts as strong too */
const STRONG = 0.25;
/** Your strongest other skill, when it does a good part of what the main one does */
export function otherStrong(cfg: GloamConfig): EngineSkill | null {
  const skills = skillsOf(cfg)?.skills ?? [];
  const main = pickSkill(skills, cfg);
  if (!main || main.once) return null;
  const yours = new Set((cfg.character?.skills ?? []).map((s) => s.name));
  const best = strongestOf(
    skills.filter((s) => {
      const gem = s.gem ?? nameOf(s);
      return (
        !s.once &&
        s.set === main.set &&
        yours.has(gem) &&
        gem !== (main.gem ?? nameOf(main))
      );
    }),
    (s) => totalOf(s, cfg),
  );
  return best && totalOf(best, cfg) >= totalOf(main, cfg) * STRONG
    ? best
    : null;
}
/** What a piece in place of yours does for that one; undefined while it is worked
 * out, or when there is none */
export function otherGain(
  cfg: GloamConfig,
  slot: string,
  text: string,
  /** with your runes in it */
  runes = false,
): { skill: string; more: number } | undefined {
  if (slot.startsWith("Set II ")) return undefined;
  const skill = otherStrong(cfg);
  if (!skill) return undefined;
  const more = num(
    triedFor(
      cfg,
      skill,
      [{ slot, text, ...(runes && { runes }) }],
      "compare",
      false,
    ),
  );
  return more === undefined ? undefined : { skill: nameOf(skill), more };
}
/** What your second weapon set does beside your main skill: 1 = as much, 0 = no damage */
export function secondShare(cfg: GloamConfig): number {
  const skills = skillsOf(cfg)?.skills ?? [];
  const main = pickSkill(skills, cfg);
  const second = pickSkill(skills, cfg, 2);
  if (!main || second?.set !== 2 || !totalOf(main, cfg)) return 0;
  return Math.min(1, totalOf(second, cfg) / totalOf(main, cfg));
}
const num = (n: Known | undefined) => (typeof n === "number" ? n : undefined);

/** What one more mod would add; null when the engine doesn't know the line */
export const lineAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  line: string,
  /** "linesGuard": to what it takes to kill you instead */
  kind: "lines" | "linesGuard" = "lines",
) => about(cfg, skill, { kind, what: line }, line) as number | null | undefined;

/** The runes in a piece you wear, "None" for an empty socket */
export const runesIn = (cfg: GloamConfig, skill: EngineSkill, slot: string) =>
  about(cfg, skill, { kind: "inside", what: slot }, slot) as
    string[] | null | undefined;

/** The runes in a slot, empty sockets left out; none until it is known */
export function runesOn(cfg: GloamConfig, slot: string): string[] {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  const all = skill && runesIn(cfg, skill, slot);
  return (all ?? []).filter((r) => r !== "None");
}

/** What another rune in a socket does; null when the engine doesn't know it */
export const runeAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  swap: RuneSwap,
  /** "runesGuard": to what it takes to kill you instead */
  kind: "runes" | "runesGuard" = "runes",
) =>
  about(
    cfg,
    skill,
    { kind, what: swap },
    `${swap.slot}/${swap.at}=${swap.rune}`,
  ) as number | null | undefined;

/** What another passive point on your amulet does, in place of its own */
export const instilAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  point: string,
  /** "instilGuard": to what it takes to kill you instead */
  kind: "instil" | "instilGuard" = "instil",
) =>
  about(cfg, skill, { kind, what: point }, point) as number | null | undefined;

/** What one more thing that is so in a fight does, or what goes when one that
 * counts already isn't */
export const stateAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  state: string,
  /** "statesGuard": to what it takes to kill you instead */
  kind: "states" | "statesGuard" = "states",
) =>
  about(cfg, skill, { kind, what: state }, state) as number | null | undefined;

/** What a piece you wear does with its mods on another base; for the second weapon
 * set it goes by the best skill you use with that one */
export function baseAdds(
  cfg: GloamConfig,
  swap: BaseSwap,
  /** "rebaseGuard": to what it takes to kill you instead */
  kind: "rebase" | "rebaseGuard" = "rebase",
) {
  const second = swap.slot.startsWith("Set II ");
  const skill = pickSkill(
    skillsOf(cfg)?.skills ?? [],
    cfg,
    second ? 2 : undefined,
  );
  if (!skill) return undefined;
  const id = `${swap.slot}=${swap.name}`;
  return about(cfg, skill, { kind, what: swap, second }, id) as
    number | null | undefined;
}

/** All of these on at once; undefined while it is worked out, null when one of them
 * can't be put on */
export function togetherOf(
  cfg: GloamConfig,
  what: EngineChange[],
): Gain | null | undefined {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill) return undefined;
  const id = hash(JSON.stringify(what));
  const say = (kind: "together" | "togetherGuard") =>
    about(cfg, skill, { kind, what }, `${id}`) as number | null | undefined;
  const damage = say("together");
  const survival = say("togetherGuard");
  if (damage === undefined || survival === undefined) return undefined;
  return damage === null || survival === null
    ? null
    : { damage, survival, whole: true };
}

/** What a ring or your amulet does at 20% quality of this catalyst */
export const catalystAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  swap: CatalystSwap,
  /** "catalyseGuard": to what it takes to kill you instead */
  kind: "catalyse" | "catalyseGuard" = "catalyse",
) =>
  about(cfg, skill, { kind, what: swap }, `${swap.slot}=${swap.name}`) as
    number | null | undefined;

/** What another gem, or another level of one, does for a skill */
export const gemAdds = (cfg: GloamConfig, skill: EngineSkill, swap: GemSwap) =>
  gemTried(cfg, skill, swap) ?? undefined;
/** The same, and null for a gem Path of Building doesn't know or can't put in */
export const gemTried = (cfg: GloamConfig, skill: EngineSkill, swap: GemSwap) =>
  about(
    cfg,
    skill,
    { kind: "gems", what: swap },
    `${swap.group ?? ""}-${swap.off ?? ""}+${swap.on ?? ""}@${swap.level ?? ""}`,
  ) as number | null | undefined;

/** What a gem you have does for a skill at another quality; null when that can't be said */
export const qualityAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  swap: { group: number; on: string; quality: number },
) =>
  about(
    cfg,
    skill,
    { kind: "gems", what: swap },
    `${swap.group} ${swap.on} ${swap.quality}%`,
  ) as number | null | undefined;

/** The supports on a skill and what each adds, the most first; none until all are known */
export function supportsOf(cfg: GloamConfig, skill: EngineSkill) {
  const all = skill.supports.map((name) => ({
    name,
    less: gemAdds(cfg, skill, { off: name }),
  }));
  if (all.some((s) => s.less === undefined)) return [];
  return (
    all
      .filter((s) => s.less! > -1)
      // what is gone without it, told as what it adds
      .map((s) => ({ name: s.name, more: 1 / (1 + s.less!) - 1 }))
      .sort((a, b) => b.more - a.more)
  );
}

/** The one you would miss least. One that costs damage is there for something else,
 * such as keeping your minions alive, so it is never that one; nor is one that the
 * rest of the build hangs on */
export const toSwap = (
  cfg: GloamConfig,
  skill: EngineSkill,
  own: ReturnType<typeof supportsOf>,
) =>
  own
    .filter(
      (s) =>
        s.more > -0.01 &&
        !keeps(cfg, skill.gem ?? nameOf(skill), s.name, s.more),
    )
    .at(-1);
/** The same supports without those that change how the skill works */
export const safeOnes = (
  cfg: GloamConfig,
  skill: EngineSkill,
  list: EngineSupport[],
) =>
  list.filter((s) =>
    noCatch(cfg, skill.gem ?? nameOf(skill), s.name, skill.types),
  );

/** Every support that fits a skill and that you don't have on it, best first */
export function supportsFor(
  cfg: GloamConfig,
  skill: EngineSkill,
): EngineSupport[] | null | undefined {
  // all parts are asked for before the first one is waited for
  const parts = Array.from({ length: PARTS }, (_, at) =>
    about(
      cfg,
      skill,
      { kind: "supports", what: { at, of: PARTS } },
      String(at),
    ),
  ) as Array<EngineSupport[] | null | undefined>;
  if (parts.includes(undefined)) return undefined;
  const found = parts.filter((p) => p != null);
  return found.length
    ? found
        .flat()
        .sort((a, b) => b.more - a.more || a.name.localeCompare(b.name))
    : null;
}
/** a second each, so an item you check in the game never waits long */
const PARTS = 5;

/** Another skill in this one's place, on the same gear, tree and supports */
export const otherSkill = (
  cfg: GloamConfig,
  skill: EngineSkill,
  name: string,
) =>
  about(cfg, skill, { kind: "skills", what: name }, name) as
    EngineOther | null | undefined;

/**
 * What pieces would switch off for want of an attribute: one they take away, or
 * one they ask for themselves. undefined: not known, or not yet.
 */
export function lacksOf(cfg: GloamConfig, what: EnginePiece[]) {
  const second = what.every((p) => p.slot.startsWith("Set II "));
  const skill = pickSkill(
    skillsOf(cfg)?.skills ?? [],
    cfg,
    second ? 2 : undefined,
  );
  if (!skill) return undefined;
  return about(
    cfg,
    skill,
    { kind: "lacks", what, second },
    what.map((p) => `${p.slot}=${hash(p.text ?? "")}`).join("|"),
  ) as EngineLack[] | null | undefined;
}
export const lacksWith = (cfg: GloamConfig, slot: string, text: string) =>
  lacksOf(cfg, [{ slot, text }]);

/** One more buff that takes Spirit; null when you can't use or pay for it */
export const buffAdds = (
  cfg: GloamConfig,
  skill: EngineSkill,
  on: string,
  spirit: number,
) =>
  about(
    cfg,
    skill,
    { kind: "buffs", what: { on, spirit } },
    `${on}/${spirit}`,
  ) as EngineBuff | null | undefined;

/** The build with these buffs switched off; null when none of them is in it */
export const withoutBuffs = (
  cfg: GloamConfig,
  skill: EngineSkill,
  names: string[],
) =>
  about(cfg, skill, { kind: "without", what: names }, names.join("/")) as
    EngineWithout | null | undefined;

/** What runs out, comes back and moves you while you use a skill, with one thing
 * changed; null when that can't be worked out */
export const vitalsOf = (
  cfg: GloamConfig,
  skill: EngineSkill,
  what: VitalTry = {},
) =>
  about(
    cfg,
    skill,
    { kind: "vitals", what, second: skill.set === 2 },
    JSON.stringify(what),
  ) as EngineVitals | null | undefined;

/** What passive points add to your damage; `second`: with the other weapons */
export function pointsAdd(
  cfg: GloamConfig,
  swap: PointSwap,
  second = false,
  /** "pointsGuard": to what it takes to kill you instead */
  kind: "points" | "pointsGuard" = "points",
): number | undefined {
  const skills = skillsOf(cfg)?.skills;
  const skill = skills && pickSkill(skills, cfg, second ? 2 : undefined);
  if (!skill) return undefined;
  return num(
    about(
      cfg,
      skill,
      { kind, what: swap, second },
      `${swap.on?.join(";") ?? ""}/${swap.off?.join(";") ?? ""}`,
    ),
  );
}

/** What it does to your other strong skills: the worst of them, 0 without any */
export function othersGain(
  cfg: GloamConfig,
  swap: PointSwap,
): number | undefined {
  const all = skillsOf(cfg)?.skills;
  const main = all && pickSkill(all, cfg);
  if (!main) return undefined;
  const gains = all
    .filter(
      (s) =>
        nameOf(s) !== nameOf(main) &&
        totalOf(s, cfg) > totalOf(main, cfg) * 0.1,
    )
    .sort((a, b) => totalOf(b, cfg) - totalOf(a, cfg))
    .slice(0, 3)
    .map((s) =>
      num(
        about(
          cfg,
          s,
          { kind: "points", what: swap, second: s.set === 2 },
          `${swap.on?.join(";") ?? ""}/${swap.off?.join(";") ?? ""}`,
        ),
      ),
    );
  return gains.some((g) => g === undefined)
    ? undefined
    : Math.min(0, ...(gains as number[]));
}

/** The skill of yours that a gem gives, the one that does damage if there are more */
export function skillOf(cfg: GloamConfig, gem: string): EngineSkill | null {
  const all = skillsOf(cfg)?.skills ?? [];
  const own = all.filter((s) => (s.gem ?? nameOf(s)) === gem);
  return own.find((s) => totalOf(s, cfg) > 0 && !s.once) ?? own[0] ?? null;
}
/** What the gem page asks; a buff that does no damage is judged by your main skill */
export const gemGains = (cfg: GloamConfig): GemGains => ({
  adds(name, swap) {
    const skill = skillOf(cfg, name);
    if (!skill) return undefined;
    if (totalOf(skill, cfg) > 0) {
      const more = gemAdds(cfg, skill, swap);
      return more === undefined ? undefined : { more };
    }
    const main = pickSkill(skillsOf(cfg)!.skills, cfg);
    if (!main) return undefined;
    const more = gemAdds(cfg, main, { ...swap, group: skill.group });
    return more === undefined ? undefined : { more, of: nameOf(main) };
  },
  part(name) {
    const skill = skillOf(cfg, name);
    const main = skill && pickSkill(skillsOf(cfg)!.skills, cfg);
    if (!main || !totalOf(main, cfg)) return undefined;
    return totalOf(skill, cfg) / totalOf(main, cfg);
  },
  least(name) {
    const skill = skillOf(cfg, name);
    if (!skill || !totalOf(skill, cfg)) return undefined;
    return toSwap(cfg, skill, supportsOf(cfg, skill));
  },
  best(name) {
    const skill = skillOf(cfg, name);
    if (!skill || !totalOf(skill, cfg)) return undefined;
    const all = supportsFor(cfg, skill);
    return all ? safeOnes(cfg, skill, all) : undefined;
  },
});

/** You, as gains.ts and whatif.ts compare you */
export const meOf = (cfg: GloamConfig): Me => ({
  res: cfg.res,
  worn: cfg.worn,
  level: cfg.level,
  stats: statsNow(cfg),
  style: styleOf(cfg),
  full: fullOf(cfg),
  guard: fullOf(cfg, "guard"),
});
