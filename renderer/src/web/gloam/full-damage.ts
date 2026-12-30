// The damage of your whole build, as Path of Building works it out: tree, gems,
// supports, jewels, gear, ailments and minions. The engine runs in the app
// (main/src/pob) and answers a moment later, so what is asked here gives nothing
// at first, and the page updates by itself once the answer is in. Until then, or
// when a build can't be worked out, the estimates in gains.ts stand in.
import { reactive, shallowReactive } from "vue";
import type {
  DamageAnswer,
  DamageAsk,
  Enemy,
  EngineBuild,
  EngineOpened,
  EnginePiece,
  EngineSkill,
} from "@ipc/engine";
import type { GloamConfig } from "./config";
import type { Me } from "./gains";
import { mainSkill, playOf, styleOf } from "./style";

export const ENEMIES: Array<[Enemy, string]> = [
  ["None", "Normal monsters"],
  ["Boss", "Map bosses"],
  ["Pinnacle", "Pinnacle bosses"],
];
export const enemyOf = (cfg: Pick<GloamConfig, "play">): Enemy =>
  playOf(cfg as GloamConfig).enemy ?? "Pinnacle";

/** null when the character was read in before the app kept the code */
export function buildOf(cfg: GloamConfig): EngineBuild | null {
  const code = cfg.character?.code;
  if (!code) return null;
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
  };
}

/** What one or more of them does a second, with the number of minions you said */
export function minionsOf(s: EngineSkill, cfg: GloamConfig): number {
  if (!s.minion) return 0;
  return playOf(cfg).minions?.[nameOf(s)] ?? Math.max(1, s.count);
}
export const totalOf = (s: EngineSkill, cfg: GloamConfig) =>
  s.own + s.minion * minionsOf(s, cfg);
/** "Skeletal Sniper", not "Skeletal Sniper Minion" */
export const nameOf = (s: EngineSkill) => s.name.replace(/ Minion$/, "");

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
    list
      .filter((s) => totalOf(s, cfg) > 0)
      // what a single use does can't be compared with damage a second
      .sort(
        (a, b) =>
          Number(a.once ?? false) - Number(b.once ?? false) ||
          totalOf(b, cfg) - totalOf(a, cfg),
      )[0] ?? null;
  const main = mainSkill(cfg);
  return (
    ((set && best(skills.filter((s) => s.set === set))) ||
      best(skills.filter((s) => nameOf(s) === main))) ??
    best(skills.filter((s) => s.gem === main)) ??
    best(skills)
  );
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
} & ({ set: EnginePiece[] } | { line: string });

/** by build: what its skills do */
const builds = shallowReactive(new Map<string, EngineOpened>());
/** by question; null when it can't be worked out */
const answers = shallowReactive(new Map<string, number | null>());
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
/** answers kept; past this the oldest go */
const KEPT = 2000;
const failed = new Map<string, number>();
let wanted: Asked | null = null;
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
}

function soon() {
  timer ??= setTimeout(work, 30);
}
async function work() {
  engine.busy = true;
  try {
    while (jobs.length || (wanted && !builds.has(wanted.key))) {
      // an older state of the build is of no use any more
      if (wanted) {
        const { key } = wanted;
        for (const j of jobs) if (j.base.key !== key) queued.delete(j.key);
        jobs = jobs.filter((j) => j.base.key === key);
      }
      const [first] = jobs;
      const base = first?.base ?? wanted;
      if (!base) break;
      const same = (j: Job) =>
        j.skill === first.skill &&
        j.second === first.second &&
        "set" in j === "set" in first;
      const now = first ? jobs.filter(same).slice(0, AT_ONCE) : [];
      jobs = jobs.filter((j) => !now.includes(j));
      let said: DamageAnswer;
      try {
        said = await send({
          build: base.build,
          ...(first && {
            ["set" in first ? "compare" : "lines"]: {
              group: first.skill.group,
              active: first.skill.active,
              minions: Math.max(1, first.minions),
              ...(first.second && { set: 2 }),
              ...("set" in first
                ? { sets: now.map((j) => ("set" in j ? j.set : [])) }
                : { lines: now.map((j) => ("line" in j ? j.line : "")) }),
            },
          }),
        });
      } catch (e) {
        said = { ok: false, error: (e as Error).message };
      }
      for (const j of now) queued.delete(j.key);
      if (!said.ok) {
        failed.set(base.key, Date.now());
        engine.error = said.error;
        for (const j of jobs) queued.delete(j.key);
        jobs = [];
        if (wanted?.key === base.key) wanted = null;
        continue;
      }
      engine.error = "";
      builds.set(base.key, said.opened);
      const out = said.compared ?? said.lines ?? [];
      now.forEach((j, i) => {
        const n = out[i];
        answers.set(j.key, typeof n === "number" ? n : null);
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

function openedOf(
  cfg: GloamConfig,
): { base: Asked; opened?: EngineOpened } | null {
  const build = buildOf(cfg);
  if (!build) return null;
  const key = [
    hash(build.code),
    build.enemy,
    ...build.worn.map((w) => `${w.slot}=${hash(w.text ?? "")}`),
  ].join("|");
  const base = { build, key };
  const opened = builds.get(key);
  if (!opened && Date.now() - (failed.get(key) ?? 0) > AGAIN) {
    wanted = base;
    soon();
  }
  return { base, opened };
}

function ask(job: Job): number | null | undefined {
  const known = answers.get(job.key);
  if (
    known === undefined &&
    !queued.has(job.key) &&
    Date.now() - (failed.get(job.base.key) ?? 0) > AGAIN
  ) {
    queued.add(job.key);
    jobs.push(job);
    wanted = job.base;
    soon();
  }
  return known;
}

// ------------------------------------------------------------ to ask from pages

/** Every skill of yours and what it does, undefined while it is worked out */
export const skillsOf = (cfg: GloamConfig) => openedOf(cfg)?.opened;

export type Full = (pieces: EnginePiece[], set?: 1 | 2) => number | undefined;

/**
 * How much more damage your build does with these pieces on, 0.1 = 10% more.
 * undefined: not known, or not yet. For the second weapon set it goes by the best
 * skill you use with that one.
 */
export function fullOf(cfg: GloamConfig): Full {
  return (pieces, set) => {
    const at = openedOf(cfg);
    if (!at?.opened) return undefined;
    const second = set
      ? set === 2
      : pieces.every((p) => p.slot.startsWith("Set II "));
    const skill = pickSkill(at.opened.skills, cfg, second ? 2 : undefined);
    if (!skill) return undefined;
    const minions = minionsOf(skill, cfg);
    const key = [
      at.base.key,
      `${skill.group}.${skill.active}x${minions}${second ? "II" : ""}`,
      ...pieces.map(
        (p) => `${p.slot}=${hash(p.text ?? "")}${p.runes ? "r" : ""}`,
      ),
    ].join("|");
    return (
      ask({ key, base: at.base, skill, minions, second, set: pieces }) ??
      undefined
    );
  };
}

/** What one more mod would add; null when the engine doesn't know the line */
export function lineAdds(
  cfg: GloamConfig,
  skill: EngineSkill,
  line: string,
): number | null | undefined {
  const at = openedOf(cfg);
  if (!at?.opened) return undefined;
  const minions = minionsOf(skill, cfg);
  const key = `${at.base.key}|${skill.group}.${skill.active}x${minions}|+${line}`;
  return ask({ key, base: at.base, skill, minions, line });
}

/** You, as gains.ts and whatif.ts compare you */
export const meOf = (cfg: GloamConfig): Me => ({
  res: cfg.res,
  worn: cfg.worn,
  stats: cfg.character?.stats,
  style: styleOf(cfg),
  full: fullOf(cfg),
});
