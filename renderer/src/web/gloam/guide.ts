// Your skills and gear beside the build you follow. The order is a rule of
// thumb: the main skill first, then the rest by what your Priorities weigh.
import { RES_KEY, STAT_LABELS } from "./build";
import {
  CharacterInfo,
  ELEMENTS,
  GloamConfig,
  GuidePiece,
  SkillInfo,
  isPair,
  slotWords,
  WornItem,
} from "./config";
import { both, type Gain } from "./gains";
import { baseOf, uniqueNamed } from "./pieces";
import { factsOf, mainSkill } from "./style";
import { goalOf, maxGemLevel } from "./suggest";

export interface Check {
  id: string;
  kind: "skill" | "gear";
  /** what the line is about: a skill or a slot */
  name: string;
  /** what to do; empty when it matches */
  todo: string;
  why: string;
  weight: number;
  /** a unique to look up a price for */
  buy?: { name: string; variant?: string };
  /** the unique it would replace, when selling that one pays a good part */
  sells?: { name: string; ex: number };
  /** more than you want to spend on a piece */
  overBudget?: boolean;
  /** nothing is known of yours, so this only says what the build has */
  unseen?: true;
  /** the build's own piece, and the slot of yours it would take */
  piece?: { slot: string; text: string };
}
/** what a unique costs in exalted, when known */
export type PriceOf = (name: string) => number | null;
/** a step you can't take yet goes behind the ones you can */
const LATER = 45;
const aOr = (w: string) => `${/^[AEIOU]/.test(w) ? "an" : "a"} ${w}`;
/** gloves and boots are worn as a pair */
const onePiece = (slot: string, base: string) =>
  isPair(slot) ? base : aOr(base);

const ROMAN = /\s+(I|II|III|IV|V)$/;
const TIER = ["", "I", "II", "III", "IV", "V"];
/** "Rapid Attacks II" is tier 2 of "Rapid Attacks" */
export function gemTier(name: string) {
  const m = ROMAN.exec(name);
  return { family: name.replace(ROMAN, ""), tier: m ? TIER.indexOf(m[1]) : 0 };
}

/** One entry a skill: a guide can hold the same one twice, for each weapon set */
function merged(skills: SkillInfo[]): SkillInfo[] {
  const out = new Map<string, SkillInfo>();
  for (const s of skills) {
    const old = out.get(s.name);
    out.set(
      s.name,
      old
        ? {
            ...old,
            level: Math.max(old.level, s.level),
            supports: [...new Set([...old.supports, ...s.supports])],
          }
        : s,
    );
  }
  return [...out.values()];
}

/** What the build has where nothing is known of yours */
function unseenSkill(goal: SkillInfo, main: boolean): Check {
  return {
    id: `skill-${goal.name}`,
    kind: "skill",
    name: goal.name,
    todo: `${goal.name}${goal.supports.length ? ` with ${goal.supports.join(", ")}` : ""}`,
    why: main ? "Its main skill." : "",
    weight: main ? 100 : 75 + Math.min(5, goal.supports.length),
    unseen: true,
  };
}

function skillCheck(
  goal: SkillInfo,
  mine: SkillInfo | undefined,
  main: boolean,
  level: number,
): Check {
  const base = { id: `skill-${goal.name}`, kind: "skill", name: goal.name };
  if (!mine) {
    return {
      ...base,
      kind: "skill",
      todo: `Get ${goal.name}`,
      why: goal.supports.length
        ? `With ${goal.supports.join(", ")}.`
        : "The build uses it without supports.",
      weight: main ? 100 : 75 + Math.min(5, goal.supports.length),
    };
  }
  const own = mine.supports.map(gemTier);
  const add: string[] = [];
  const raise: string[] = [];
  for (const name of goal.supports) {
    const { family, tier } = gemTier(name);
    const has = own.filter((s) => s.family === family);
    if (!has.length) add.push(name);
    else if (Math.max(...has.map((s) => s.tier)) < tier) raise.push(name);
  }
  const wanted = new Set(goal.supports.map((s) => gemTier(s).family));
  const extra = mine.supports.filter((s) => !wanted.has(gemTier(s).family));
  // no use asking for a level the gem can't have yet
  const reach = Math.min(goal.level, maxGemLevel(level));
  // 0: you named it, and its level is not known
  const behind = mine.level > 0 && reach - mine.level >= 2;
  const todo = [
    add.length && `add ${add.join(", ")}`,
    raise.length && `raise to ${raise.join(", ")}`,
    behind && `level ${mine.level} to ${reach}`,
  ].filter(Boolean);
  return {
    ...base,
    kind: "skill",
    todo: todo.length ? `${goal.name}: ${todo.join("; ")}` : "",
    why:
      todo.length && extra.length && add.length
        ? `The build doesn't use your ${extra.join(", ")} here.`
        : "",
    weight:
      (main ? 85 : 50) +
      Math.min(10, add.length * 3 + raise.length + (behind ? 2 : 0)),
  };
}

const RES = new Set(["coldRes", "chaosRes", "lightRes", "fireRes"]);
const pair = (slot: string) =>
  /ring$/.test(slot)
    ? ["Left ring", "Right ring"]
    : /^Set (I+) /.test(slot)
      ? [
          slot.replace(/(main|off) hand/, "main hand"),
          slot.replace(/(main|off) hand/, "off hand"),
        ]
      : [slot];

function gearCheck(
  goal: GuidePiece,
  mine: WornItem | undefined,
  cfg: GloamConfig,
  priceOf: PriceOf,
): Check {
  const slot = slotWords(goal.slot);
  const base = { id: `gear-${goal.slot}`, kind: "gear", name: goal.slot };
  const offSet = /^Set I{2,} /.test(goal.slot);
  const level = cfg.character?.level ?? (cfg.level > 1 ? cfg.level : Infinity);
  // without an import, a slot with nothing in it was only never saved
  const unseen = !mine && (!cfg.character || cfg.character.made != null);
  /** what it takes to wear it, when that is more than you are */
  const tooHigh = (needs?: number) => (needs && needs > level ? needs : 0);
  const baseNeeds = tooHigh(baseOf(goal.base)?.level);
  if (goal.rarity === "Unique") {
    const has = mine?.rarity === "Unique" && mine.name === goal.name;
    if (has) {
      return { ...base, kind: "gear", todo: "", why: "", weight: 0 };
    }
    const needs = tooHigh(uniqueNamed(goal.name)?.level);
    const price = priceOf(goal.name);
    const own = mine?.rarity === "Unique" ? priceOf(mine.name) : null;
    const overBudget = price != null && price > cfg.budgetEx;
    return {
      ...base,
      kind: "gear",
      todo: `Get ${goal.name} for your ${slot}`,
      why: [
        mine ? `You wear ${mine.name}.` : unseen ? "" : "The slot is empty.",
        needs && `It needs level ${needs}.`,
      ]
        .filter(Boolean)
        .join(" "),
      weight: (offSet ? 60 : 72) - (needs || overBudget ? LATER : 0),
      buy: { name: goal.name },
      ...(own && price && own >= price * 0.2
        ? { sells: { name: mine!.name, ex: own } }
        : {}),
      ...(overBudget ? { overBudget } : {}),
      ...(unseen ? { unseen } : {}),
    };
  }
  const label = (key: string) => STAT_LABELS[key] ?? key;
  const list = (keys: string[]) => keys.map(label).join(", ").toLowerCase();
  if (unseen) {
    return {
      ...base,
      kind: "gear",
      todo: `${slot[0].toUpperCase()}${slot.slice(1)}: ${onePiece(slot, goal.base)}${goal.mods.length ? ` with ${list([...new Set(goal.mods.map((m) => m.key))])}` : ""}`,
      why: baseNeeds
        ? `That base needs level ${baseNeeds}, so take a lower one for now.`
        : "",
      weight: offSet ? 40 : 60,
      unseen,
    };
  }
  if (!mine) {
    return {
      ...base,
      kind: "gear",
      todo: `Fill your ${slot}`,
      why: `The build wears ${onePiece(slot, goal.base)}${goal.mods.length ? ` with ${list(goal.mods.map((m) => m.key))}` : ""}.${baseNeeds ? ` That one needs level ${baseNeeds}, so take a lower base for now.` : ""}`,
      weight: offSet ? 55 : 82,
    };
  }
  if (goal.category && mine.category && goal.category !== mine.category) {
    return {
      ...base,
      kind: "gear",
      todo: `Change your ${slot} to ${onePiece(slot, goal.base)}`,
      why: `You use ${mine.name}, another kind of item.${baseNeeds ? ` That base needs level ${baseNeeds}, so take a lower one of its kind for now.` : ""}`,
      weight: offSet ? 55 : 80,
    };
  }
  if (mine.rarity === "Unique") {
    return {
      ...base,
      kind: "gear",
      todo: "",
      why: `Yours is a unique, ${mine.name}, so its mods aren't compared.`,
      weight: 0,
    };
  }
  const own = new Set(
    mine.mods.flatMap((m) => [
      ...(m.key ? [m.key] : []),
      ...m.els.map((el) => RES_KEY[el]),
    ]),
  );
  // a resistance you have enough of can sit on any piece
  const enough = (key: string) =>
    RES.has(key) &&
    ELEMENTS.some(
      (el) =>
        RES_KEY[el] === key &&
        cfg.res[el] != null &&
        cfg.res[el]! >= goalOf(el),
    );
  const missing = [
    ...new Set(
      goal.mods
        .map((m) => m.key)
        .filter((k) => !own.has(k) && !enough(k) && (cfg.weights[k] ?? 0) > 0),
    ),
  ].sort((a, b) => (cfg.weights[b] ?? 0) - (cfg.weights[a] ?? 0));
  const worth = missing.reduce((sum, k) => sum + (cfg.weights[k] ?? 0), 0);
  return {
    ...base,
    kind: "gear",
    todo: missing.length
      ? `Your ${slot} ${isPair(slot) ? "lack" : "lacks"} ${list(missing)}`
      : "",
    why: missing.length
      ? `${mine.name}. The build's base is ${goal.base}${baseNeeds ? `, from level ${baseNeeds}` : ""}.`
      : "",
    weight: (offSet ? 20 : 35) + Math.min(30, worth * 2),
  };
}

export interface Compared {
  /** still missing or different, most important first */
  todo: Check[];
  /** ticked by hand since your last import */
  ticked: Check[];
  same: Check[];
  /** what the build has where nothing is known of yours, ticked or not */
  unseen: Array<Check & { done: boolean }>;
  /** skills you use and the build doesn't */
  extra: string[];
  /** your character is of another class than the build */
  otherClass: boolean;
}

const NOBODY: CharacterInfo = {
  importedAt: 0,
  level: 1,
  className: "",
  ascendancy: "",
  stats: {},
  skills: [],
  unread: [],
};

export function compareBuild(
  cfg: GloamConfig,
  priceOf: PriceOf = () => null,
): Compared | null {
  const { guide, character } = cfg;
  if (!guide) return null;
  const skills = guide.skillSets[guide.skillPick] ?? guide.skillSets[0];
  const gear = guide.gearSets[guide.gearPick] ?? guide.gearSets[0];
  const checks: Check[] = [];

  const mySkills = merged(character?.skills ?? []);
  // one made off the game knows only the gems you read in, and not always their
  // supports
  const made = character?.made != null;
  // the code points at its first group until its maker picks one
  const said = skills?.main[0];
  const main =
    said && !factsOf(said)
      ? said
      : skills
        ? mainSkill({
            ...cfg,
            character: {
              ...(character ?? NOBODY),
              code: guide.code,
              skills: skills.skills,
              main: skills.main,
            },
          })
        : null;
  for (const goal of merged(skills?.skills ?? [])) {
    const mine = mySkills.find((s) => s.name === goal.name);
    checks.push(
      character && (mine || !made)
        ? skillCheck(
            goal,
            made && mine && !mine.supports.length
              ? { ...mine, supports: goal.supports }
              : mine,
            goal.name === main,
            character.level,
          )
        : unseenSkill(goal, goal.name === main),
    );
  }
  // rings and the two hands can be either way round: a unique, then a kind
  // that matches goes first
  if ((cfg.worn.length || !character) && gear) {
    const left = new Set(cfg.worn);
    const take = (goal: GuidePiece, fits: (w: WornItem) => boolean) => {
      const spots = [goal.slot, ...pair(goal.slot)];
      for (const slot of spots) {
        const hit = [...left].find((w) => w.slot === slot && fits(w));
        if (hit) {
          left.delete(hit);
          return hit;
        }
      }
    };
    const found = new Map<GuidePiece, WornItem | undefined>();
    const round = (
      goals: GuidePiece[],
      fits: (g: GuidePiece) => (w: WornItem) => boolean,
    ) => {
      for (const g of goals) {
        if (!found.get(g)) found.set(g, take(g, fits(g)));
      }
    };
    round(
      gear.gear.filter((g) => g.rarity === "Unique"),
      (g) => (w) => w.rarity === "Unique" && w.name === g.name,
    );
    round(gear.gear, (g) => (w) => w.category === g.category);
    round(gear.gear, () => () => true);
    for (const g of gear.gear)
      checks.push({
        ...gearCheck(g, found.get(g), cfg, priceOf),
        ...(g.text && {
          piece: { slot: found.get(g)?.slot ?? g.slot, text: g.text },
        }),
      });
  }

  const open = checks.filter((c) => c.todo && !c.unseen);
  const isDone = (c: Check) => guide.done.includes(c.todo);
  const wanted = new Set(skills?.skills.map((s) => s.name));
  return {
    todo: open.filter((c) => !isDone(c)).sort((a, b) => b.weight - a.weight),
    ticked: open.filter(isDone),
    same: checks.filter((c) => !c.todo),
    unseen: checks
      .filter((c) => c.unseen)
      .sort((a, b) => b.weight - a.weight)
      .map((c) => ({ ...c, done: isDone(c) })),
    extra:
      skills && character
        ? mySkills.map((s) => s.name).filter((n) => !wanted.has(n))
        : [],
    otherClass: Boolean(
      character &&
      guide.className &&
      character.className &&
      character.className !== guide.className,
    ),
  };
}

/** The pieces change places among themselves, the one that does most for you
 * first; skills and what wasn't worked out stay where they are */
export function byGain(todo: Check[], onYou: Map<string, Gain>): Check[] {
  const known = todo.filter((c) => onYou.has(c.id));
  const best = [...known].sort(
    (a, b) => both(onYou.get(b.id)!) - both(onYou.get(a.id)!),
  );
  return todo.map((c) => (onYou.has(c.id) ? best.shift()! : c));
}

/** What of a piece is worth keeping for the comparison */
export const pieceOf = (w: WornItem): GuidePiece => ({
  slot: w.slot,
  name: w.name,
  base: w.base ?? w.name,
  rarity: w.rarity ?? "",
  category: w.category,
  mods: w.mods.flatMap((m) =>
    m.els.length
      ? m.els.map((el) => ({ key: RES_KEY[el], value: m.value }))
      : m.key
        ? [{ key: m.key, value: m.value }]
        : [],
  ),
});
