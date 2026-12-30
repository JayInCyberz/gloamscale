// Is this item worth crafting on, what to try, and when to stop.
//
// What each orb does and the lowest modifier level of Greater and Perfect orbs
// were read from two crafting guides for 1.0 on 2026-12-29. Which mods can land
// on which base comes from Path of Building's tables. Nobody outside GGG knows
// how often each mod comes up, so every tier counts as equally likely here and
// the chances are rough. No Vue here, so the rules can be tested alone.
import { ItemRarity, ParsedItem } from "@/parser";
import { WEAPON } from "@/parser/meta";
import {
  Element,
  ELEMENTS,
  fitOf,
  FitResult,
  GloamConfig,
  resOf,
  ScoredMod,
  scoreLine,
  scoreMods,
  STAT_LABELS,
} from "./build";

type Side = "p" | "s";
/** side, group, modifier level, affix name, stat lines, where it can appear */
type RawMod = [Side, string, number, string, string[], string[]];
export interface CraftData {
  mods: RawMod[];
  bases: Record<string, number>;
  /** what the base is, and its tags */
  sets: Array<[string, string[]]>;
  essences: Array<[string, Record<string, number>]>;
}

let DATA: CraftData | null = null;
export function setCraftData(data: CraftData) {
  DATA = data;
}
let loading: Promise<void> | null = null;
export function loadCraftData(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/craft.json`)
    .then((r) => r.json())
    .then(setCraftData)
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Lowest modifier level a Greater or Perfect orb can add */
const FLOOR = {
  small: { "": 0, "Greater": 44, "Perfect": 70 },
  big: { "": 0, "Greater": 35, "Perfect": 50 },
};
type Grade = keyof (typeof FLOOR)["big"];
const GRADES: Grade[] = ["", "Greater", "Perfect"];
const called = (grade: Grade, orb: string) => (grade ? `${grade} ${orb}` : orb);

interface Mod {
  side: Side;
  group: string;
  level: number;
  name: string;
  lines: ScoredMod[];
}

export interface Step {
  /** the orb's name as the trade site writes it */
  use: string;
  /** most of them this plan uses */
  upTo: number;
}

export interface CraftPlan {
  steps: Step[];
  /** 0-1, how often it ends better than what you wear */
  chance: number;
  /** 0-1, how often it ends worse than it started */
  worse: number;
  /** average and most it costs, in exalted */
  cost: number;
  most: number;
}

/** a mod worth hoping for, at the best tier the item can get */
export interface Wanted {
  label: string;
  best: string;
  side: Side;
  key: string | null;
  value: number;
}

export interface CraftAdvice {
  kind: "try" | "stop" | "no";
  title: string;
  why: string;
  plan: CraftPlan | null;
  /** the mods worth hoping for that can still land, best first */
  wanted: Wanted[];
  stop: string[];
}

const NUM = /\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g;

/** "+(41-45)% to Cold Resistance": its average roll, and the line with # for numbers */
function readLine(line: string) {
  const values: number[] = [];
  const ref = line.replace(NUM, (_, lo, hi, one) => {
    values.push(one != null ? Number(one) : (Number(lo) + Number(hi)) / 2);
    return "#";
  });
  const value = values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;
  return { ref, value, mid: ref.replaceAll("#", String(value)) };
}

function toMod(raw: RawMod, itemClass: string, weapon: boolean): Mod {
  const [side, group, level, name, lines] = raw;
  return {
    side,
    group,
    level,
    name,
    lines: lines.map((shown, i) => {
      const { ref, value, mid } = readLine(shown);
      return scoreLine(itemClass, weapon, ref, value, {
        line: mid,
        shown,
        second: i > 0,
      });
    }),
  };
}

/** The first of the mod's tags that the base has decides */
function canSpawn(raw: RawMod, tags: string[]) {
  for (const tag of raw[5]) {
    if (tag.startsWith("!")) {
      if (tags.includes(tag.slice(1))) return false;
    } else if (tags.includes(tag)) return true;
  }
  return false;
}

/**
 * What an orb can add. A mod whose best tier is under the orb's floor can still
 * come up in its best tier, as long as the item level allows that tier.
 */
export function poolFor(all: Mod[], itemLevel: number, floor: number): Mod[] {
  const top = new Map<string, number>();
  const id = (m: Mod) => `${m.side}|${m.group}`;
  for (const m of all) top.set(id(m), Math.max(top.get(id(m)) ?? 0, m.level));
  return all.filter((m) => {
    const best = top.get(id(m))!;
    return m.level <= itemLevel && m.level >= Math.min(floor, best);
  });
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Action =
  | { do: "add"; pool: Mod[]; cap: number; price: number; min?: boolean }
  | { do: "swap"; pool: Mod[]; price: number }
  | { do: "set"; mod: Mod; price: number };

const RUNS = 600;

const affixes = (item: ParsedItem) =>
  item.newMods.filter(
    (m) => m.info.generation === "prefix" || m.info.generation === "suffix",
  );

const untouchable = (item: ParsedItem) =>
  item.isCorrupted
    ? "It is corrupted, so orbs no longer work on it."
    : item.isMirrored
      ? "A mirrored item can't be changed."
      : item.isSanctified || item.isUnmodifiable
        ? "This item can't be changed any more."
        : null;

/** What can land on the item's base, and how full the item is */
function standing(item: ParsedItem, setAt: number) {
  const [kind, tags] = DATA!.sets[setAt];
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const weapon = item.category != null && WEAPON.has(item.category);
  const all = DATA!.mods
    .filter((m) => canSpawn(m, tags))
    .map((m) => toMod(m, itemClass, weapon));
  const now = affixes(item);
  const count = (side: string) =>
    now.filter((m) => m.info.generation === side).length;
  const start = {
    p: count("prefix"),
    s: count("suffix"),
    groups: new Set(
      now.flatMap((m) => {
        const side = m.info.generation === "prefix" ? "p" : "s";
        const hit = all.find((a) => a.name === m.info.name && a.side === side);
        return hit ? [`${side}|${hit.group}`] : [];
      }),
    ),
  };
  return { kind, itemClass, weapon, all, start };
}

/**
 * null for things you don't craft on, and when the item text doesn't name its
 * prefixes and suffixes.
 */
export function adviseCraft(
  item: ParsedItem,
  fit: FitResult,
  cfg: GloamConfig,
  /** price in exalted by name, null when unknown */
  priceOf: (name: string) => number | null,
  /** what it could be listed for now, in exalted */
  worth: number | null,
): CraftAdvice | null {
  if (!DATA || item.isUnidentified || !item.itemLevel) return null;
  const rarity = item.rarity;
  if (
    rarity !== ItemRarity.Normal &&
    rarity !== ItemRarity.Magic &&
    rarity !== ItemRarity.Rare
  )
    return null;
  const setAt = DATA.bases[item.info.refName];
  if (setAt === undefined) return null;
  const no = (
    why: string,
    title = "Leave it",
    kind: "no" | "stop" = "no",
  ): CraftAdvice => ({ kind, title, why, plan: null, wanted: [], stop: [] });

  const now = affixes(item);
  if (rarity !== ItemRarity.Normal && !now.length) return null;
  // the price card already says what to do with items for other builds
  if (!fit.usable) return null;
  const blocked = untouchable(item);
  if (blocked) return no(blocked);

  const { kind, itemClass, weapon, all, start } = standing(item, setAt);
  const ilvl = item.itemLevel;

  // ---- what is on it now
  const lines = scoreMods(item);
  // each mod's own lines, so a swap can take one away again
  const own = now.map((m) => ({
    side: (m.info.generation === "prefix" ? "p" : "s") as Side,
    group:
      all.find(
        (a) =>
          a.name === m.info.name &&
          a.side === (m.info.generation === "prefix" ? "p" : "s"),
      )?.group ?? "",
    lines: scoreMods({ ...item, newMods: [m] } as ParsedItem),
  }));
  const fixed = scoreMods({
    ...item,
    newMods: item.newMods.filter((m) => !now.includes(m)),
  } as ParsedItem);

  // ---- when is it good enough
  const worn = cfg.worn
    .filter((w) => w.slot === fit.slot)
    .find((w) => w.name === fit.wornName);
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const r = cfg.res[el];
    if (r != null) base[el] = r - (worn ? resOf(worn.mods, el) : 0);
  }
  const score = (mods: ScoredMod[]) =>
    fitOf(mods, cfg.weights, base, cfg.useCaps);
  const before = score(lines);
  const beat =
    fit.wornScore != null
      ? Math.max(fit.wornScore * 1.1, fit.wornScore + 0.5)
      : 6;
  const goal = fit.upgrade ? before + 1.5 : beat;
  // a first upgrade is worth the whole budget, a better one on top half of it
  const prize = cfg.budgetEx * (fit.upgrade ? 0.5 : 1);
  const keep = Math.max(worth ?? 0, fit.upgrade ? prize : 0);

  if (!fit.upgrade && worth != null && worth >= cfg.budgetEx) {
    return no(
      "It sells for more than your upgrade budget. Sell it and buy a finished piece.",
      "Sell it instead",
      "stop",
    );
  }

  const cap = rarity === ItemRarity.Rare ? 3 : 1;
  const open = { p: Math.max(0, 3 - start.p), s: Math.max(0, 3 - start.s) };
  const lands = poolFor(all, ilvl, 0).filter(
    (m) => open[m.side] > 0 && !start.groups.has(`${m.side}|${m.group}`),
  );
  const wanted = wantedFrom(lands, (m) => score([...lines, ...m]) - before);

  // ---- the plans
  const price = (name: string) =>
    name === "Exalted Orb" ? 1 : (priceOf(name) ?? null);
  const pools = new Map<number, Mod[]>();
  const pool = (floor: number) => {
    if (!pools.has(floor)) pools.set(floor, poolFor(all, ilvl, floor));
    return pools.get(floor)!;
  };
  const plans: Array<{ steps: Step[]; actions: Action[] }> = [];
  /** left out when a price is missing: a plan with a hidden cost is no plan */
  const plan = (parts: Array<[string, number, (p: number) => Action]>) => {
    const used = parts.filter(([, n]) => n > 0);
    const costs = used.map(([name]) => price(name));
    if (!used.length || costs.some((c) => c == null)) return;
    plans.push({
      steps: used.map(([use, upTo]) => ({ use, upTo })),
      actions: used.flatMap(([, n, make], i) =>
        Array.from({ length: n }, () => make(costs[i]!)),
      ),
    });
  };
  const add =
    (floor: number, max: number, min = false) =>
    (p: number): Action => ({
      do: "add",
      pool: pool(floor),
      cap: max,
      price: p,
      min,
    });

  if (rarity === ItemRarity.Rare) {
    const free = open.p + open.s;
    if (free) {
      for (const g of GRADES) {
        for (let n = 1; n <= free; n += 1) {
          plan([[called(g, "Exalted Orb"), n, add(FLOOR.big[g], 3)]]);
        }
      }
    } else {
      for (const g of GRADES) {
        plan([
          [
            called(g, "Chaos Orb"),
            1,
            (p) => ({ do: "swap", pool: pool(FLOOR.big[g]), price: p }),
          ],
        ]);
      }
    }
  } else {
    // the cheap steps to a magic item with both mods
    const first: Array<[string, number, (p: number) => Action]> = [
      [
        "Orb of Transmutation",
        rarity === ItemRarity.Normal ? 1 : 0,
        add(0, 1, true),
      ],
      [
        "Orb of Augmentation",
        start.p + start.s >= 2 ? 0 : 1,
        add(0, cap, true),
      ],
    ];
    const essences = DATA.essences.flatMap(([name, on]) => {
      const raw = on[kind] === undefined ? null : DATA!.mods[on[kind]];
      if (!raw) return [];
      const mod = toMod(raw, itemClass, weapon);
      return score([...lines, ...mod.lines]) - before >= 0.5
        ? [{ name, mod }]
        : [];
    });
    for (const g of GRADES) {
      for (const n of [0, 1, 2, 3]) {
        const then: Array<[string, number, (p: number) => Action]> = [
          [called(g, "Exalted Orb"), n, add(FLOOR.big[g], 3)],
        ];
        plan([
          ...first,
          [called(g, "Regal Orb"), 1, add(FLOOR.big[g], 3, true)],
          ...then,
        ]);
        for (const { name, mod } of essences) {
          if (start.groups.has(`${mod.side}|${mod.group}`)) continue;
          plan([
            ...first,
            [name, 1, (p) => ({ do: "set", mod, price: p })],
            ...then,
          ]);
        }
      }
    }
  }

  // ---- play each one out
  const play = (actions: Action[], runs: number) => {
    const rnd = random(7);
    let won = 0;
    let lost = 0;
    let spent = 0;
    for (let run = 0; run < runs; run += 1) {
      const mods = own.slice();
      let value = before;
      const flat = () => [...fixed, ...mods.flatMap((m) => m.lines)];
      const roll = (from: Mod[], max: number) => {
        const p = mods.filter((m) => m.side === "p").length;
        const s = mods.length - p;
        const can = from.filter(
          (m) =>
            (m.side === "p" ? p : s) < max &&
            !mods.some((o) => o.side === m.side && o.group === m.group),
        );
        const got = can[Math.floor(rnd() * can.length)];
        if (got) mods.push(got);
        return Boolean(got);
      };
      for (const a of actions) {
        // magic items go on to rare: only a rare can be judged finished
        if (value >= goal && !(a.do === "add" && a.min) && a.do !== "set")
          break;
        if (a.do === "swap") {
          mods.splice(Math.floor(rnd() * mods.length), 1);
          roll(a.pool, 3);
        } else if (a.do === "set") {
          if (mods.some((m) => m.group === a.mod.group)) continue;
          mods.push(a.mod);
        } else if (!roll(a.pool, a.cap)) break;
        spent += a.price;
        value = score(flat());
      }
      if (value >= goal) won += 1;
      else if (value < before - 0.3) lost += 1;
    }
    return {
      chance: won / runs,
      worse: lost / runs,
      cost: spent / runs,
      most: actions.reduce((s, a) => s + a.price, 0),
    };
  };
  const net = (p: Omit<CraftPlan, "steps">) =>
    p.chance * prize - p.cost - p.worse * keep;
  let best: (CraftPlan & { actions: Action[] }) | null = null;
  let hope = 0;
  for (const p of plans) {
    const result = play(p.actions, RUNS);
    hope = Math.max(hope, result.chance);
    if (result.most > cfg.budgetEx) continue;
    const next = { ...result, steps: p.steps, actions: p.actions };
    if (!best || net(next) > net(best)) best = next;
  }

  if (!plans.length) {
    return no("Orb prices aren't loaded yet, so the cost is unknown.", "Wait");
  }
  const full = rarity === ItemRarity.Rare && open.p + open.s === 0;
  // play the pick out again with more runs, so a lucky streak doesn't choose it
  const sure = best && { ...best, ...play(best.actions, RUNS * 5) };
  if (!sure || net(sure) <= 0 || sure.chance < 0.05) {
    return {
      kind: "stop",
      title: fit.upgrade ? "Stop, use it as it is" : "Not worth it",
      wanted: [],
      stop: [],
      plan: null,
      why: fit.upgrade
        ? full
          ? "It is good enough to wear and it is full. A Chaos Orb would swap out a random mod."
          : "It is good enough to wear, and more orbs cost more than they are likely to add."
        : full
          ? "All six mods are taken. A Chaos Orb swaps out a random one, and that rarely saves it."
          : !wanted.length
            ? "Nothing you need fits in the open spots."
            : hope < 0.05
              ? "Even good luck would rarely make it an upgrade."
              : `The best try works ${roughly(hope)} times. A finished piece within your budget is the better buy.`,
    };
  }

  const stop = [
    `its fit reaches ${Math.round(goal * 10) / 10} (now ${before})`,
    full ? "you used this one orb" : "the orbs above are used up",
  ];
  if (sure.worse >= 0.05) stop.push("it got worse: don't chase it");
  return {
    kind: "try",
    title: "Worth a try",
    why: fit.upgrade
      ? "It is good enough to wear already. This could make it better."
      : "",
    plan: {
      steps: sure.steps,
      chance: sure.chance,
      worse: sure.worse,
      cost: sure.cost,
      most: sure.most,
    },
    wanted: full ? [] : wanted,
    stop,
  };
}

/** The stats that would lift the item most, each at the best tier it can reach */
function wantedFrom(
  pool: Mod[],
  gain: (lines: ScoredMod[]) => number,
  least = 1,
  most = 4,
) {
  const best = new Map<string, { m: Mod; g: number }>();
  for (const m of pool) {
    const g = gain(m.lines);
    const had = best.get(`${m.side}|${m.group}`);
    if (!had || m.level > had.m.level) {
      best.set(`${m.side}|${m.group}`, { m, g });
    }
  }
  return [...best.values()]
    .filter((b) => b.g >= least)
    .sort((a, b) => b.g - a.g)
    .slice(0, most)
    .map(({ m }) => {
      const main = m.lines[0];
      return {
        label: main.key
          ? STAT_LABELS[main.key]
          : main.els.length === 3
            ? "All elemental res"
            : main.text,
        best: m.lines.map((l) => l.text).join(", "),
        side: m.side,
        key: main.key,
        value: main.value,
      };
    });
}

/** a mod buyers look for, at a roll worth paying for */
export const SELLS = 2.5;
const pull = (lines: ScoredMod[]) =>
  Math.max(0, ...lines.map((m) => m.demand * m.quality));

export interface SaleCraft {
  steps: Step[];
  /** 0-1, how often at least one of the mods below lands */
  chance: number;
  /** what the orbs cost if you use them all, in exalted */
  most: number;
  /** what a finished one must sell for before this pays, in exalted */
  breakEven: number;
  wanted: Wanted[];
  /** the good mods it has already */
  has: ScoredMod[];
}

/**
 * Finishing an item to sell it: two good mods already, room for another.
 * What a finished one sells for is not known here, so it gives the price where
 * it starts to pay instead of a yes or no.
 */
export function craftToSell(
  item: ParsedItem,
  priceOf: (name: string) => number | null,
  worth: number | null,
  budget: number,
): SaleCraft | null {
  if (!DATA || item.isUnidentified || !item.itemLevel || untouchable(item))
    return null;
  const magic = item.rarity === ItemRarity.Magic;
  if (!magic && item.rarity !== ItemRarity.Rare) return null;
  const setAt = DATA.bases[item.info.refName];
  if (setAt === undefined || !affixes(item).length) return null;
  const has = affixes(item)
    .map((m) => scoreMods({ ...item, newMods: [m] } as ParsedItem))
    .filter((lines) => pull(lines) >= SELLS)
    .map((lines) => lines[0]);
  if (has.length < 2) return null;
  const { all, start } = standing(item, setAt);
  const open = { p: Math.max(0, 3 - start.p), s: Math.max(0, 3 - start.s) };
  const free = open.p + open.s;
  if (!free) return null;
  const fits = (m: Mod) =>
    open[m.side] > 0 && !start.groups.has(`${m.side}|${m.group}`);
  const wanted = wantedFrom(
    poolFor(all, item.itemLevel, 0).filter(fits),
    (lines) => pull(lines),
    SELLS,
    8,
  );
  if (!wanted.length) return null;

  let best: SaleCraft | null = null;
  for (const g of GRADES) {
    const share = (floor: number) => {
      const pool = poolFor(all, item.itemLevel!, floor).filter(fits);
      return pool.length
        ? pool.filter((m) => pull(m.lines) >= SELLS).length / pool.length
        : 0;
    };
    const orb = called(g, "Exalted Orb");
    const each = orb === "Exalted Orb" ? 1 : priceOf(orb);
    const regal = called(g, "Regal Orb");
    const first = magic ? priceOf(regal) : 0;
    if (each == null || first == null) continue;
    const hit = share(FLOOR.big[g]);
    if (!hit) continue;
    for (let n = magic ? 0 : 1; n <= Math.min(2, free - (magic ? 1 : 0)); n++) {
      const tries = n + (magic ? 1 : 0);
      const most = first + n * each;
      if (!tries || most > budget) continue;
      const chance = 1 - (1 - hit) ** tries;
      const breakEven = (worth ?? 0) + most / chance;
      if (best && breakEven >= best.breakEven) continue;
      best = {
        steps: [
          ...(magic ? [{ use: regal, upTo: 1 }] : []),
          ...(n ? [{ use: orb, upTo: n }] : []),
        ],
        chance,
        most,
        breakEven,
        wanted,
        has,
      };
    }
  }
  return best;
}

/** One line for the price window */
export function craftLine(a: CraftAdvice, fmtEx: (ex: number) => string) {
  if (!a.plan) return `${a.title}. ${a.why}`;
  const steps = a.plan.steps
    .map((s) => (s.upTo > 1 ? `up to ${s.upTo} ${s.use}s` : s.use))
    .join(", then ");
  return `${a.title}: ${steps}. Works ${roughly(a.plan.chance)} times, costs ${fmtEx(a.plan.most)} at most.`;
}

/** "about 1 in 4": more digits would claim more than anyone knows */
export function roughly(chance: number): string {
  if (chance >= 0.95) return "nearly 10 in 10";
  if (chance >= 0.62) return `about ${Math.round(chance * 10)} in 10`;
  if (chance >= 0.4) return "about 1 in 2";
  return `about 1 in ${Math.round(1 / chance)}`;
}

/** What an orb does, and why it is the one to use here */
export function orbDoes(name: string): string {
  const grade = /^(Greater|Perfect) /.exec(name)?.[1];
  const floor = grade
    ? ` The ${grade.toLowerCase()} kind can't roll the lowest tiers, which is what you pay extra for.`
    : "";
  if (/Transmutation/.test(name))
    return `Makes a normal item magic, with one random mod. The cheapest way to see if something good lands.${floor}`;
  if (/Augmentation/.test(name))
    return `Adds a second mod to a magic item. It never removes the first one.${floor}`;
  if (/Regal/.test(name))
    return `Makes a magic item rare and adds a mod. Both mods it has stay.${floor}`;
  if (/Alchemy/.test(name))
    return "Makes a normal item rare with four random mods.";
  if (/Exalted/.test(name))
    return `Adds one random mod to an open spot. Nothing you have can be lost, so it goes before anything that swaps mods.${floor}`;
  if (/Chaos/.test(name))
    return `Takes one random mod away and adds one. It can take the best one, so it is only used when no spot is open.${floor}`;
  if (/Essence/.test(name))
    return "The mod it names always lands, so this step can't miss.";
  return "";
}
