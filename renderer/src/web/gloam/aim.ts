// The piece you are after, mod by mod: which of its mods orbs can bring, how to get
// them on a base, and what to do with each way it can end. No Vue here.
import { clash } from "./families";
import { play, type Piece, type Side, type Start, waysFrom } from "./bench";
import {
  boneMods,
  type CraftPlan,
  fitWorth,
  idOf,
  landing,
  type Mod,
  NOT_WEAPON,
  otherWays,
  pickWay,
  planOf,
  oftenIn,
  poolFor,
  type Route,
  routeOf,
  type ScratchPlan,
  setAtOf,
  toolsFor,
  kindOf,
} from "./craft";
import {
  type Element,
  type GloamConfig,
  type ScoredMod,
  STAT_LABELS,
} from "./build";

/** a mod of the piece you are after, found back in the crafting tables */
export interface AimMod {
  /** side and group, "p|IncreasedLife" */
  id: string;
  side: Side;
  /** the modifier level of the tier it has */
  level: number;
  label: string;
  /** what the lines look like at that tier: "+(80-99) to maximum Life" */
  shown: string[];
  lines: ScoredMod[];
}
export const groupOf = (m: Pick<AimMod, "id">) => m.id.slice(2);
export interface AimMods {
  mods: AimMod[];
  /** lines no orb brings: special mods, or a kind of item the tables don't have */
  rest: string[];
}

const NUM = /\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g;
const plain = (line: string) => line.replace(/^\+/, "").trim();
/** the line with # for its numbers, and those numbers as [least, most] */
function rangesOf(line: string) {
  const ranges: Array<[number, number]> = [];
  const ref = plain(
    line.replace(NUM, (_, lo, hi, one) => {
      ranges.push(
        one != null ? [Number(one), Number(one)] : [Number(lo), Number(hi)],
      );
      return "#";
    }),
  );
  const mean = (i: 0 | 1) =>
    ranges.length ? ranges.reduce((a, r) => a + r[i], 0) / ranges.length : 0;
  return { ref, lo: mean(0), hi: mean(1) };
}

/** a line without its numbers, short enough for a list */
export const shortLine = (line: string) =>
  line
    .replace(NUM, "#")
    .replace(/^Leech(?:es)? .+ as (Life|Mana)$/, "$1 leech")
    .replace(/^Gain #% of (?:.+ )?Damage as Extra /, "Extra ")
    .replace(/^Allies in your Presence \w+ /, "Allies: ")
    .replace(/^Adds # to # /, "Added ")
    .replace(/# to # /g, "")
    .replace(/\+?#%? ?(to )?/g, "")
    .trim();

export const labelOf = (m: { lines: ScoredMod[] }): string =>
  m.lines
    .map((l) =>
      // of two mods under one name each says what it is
      /Recharge Rate/.test(l.text)
        ? "Energy shield recharge"
        : l.key &&
            ![
              "extraDmg",
              "typeDmg",
              "attackEle",
              "minionDmg",
              "skillLevel",
            ].includes(l.key)
          ? // a flat amount and a share are two mods under one name
            `${/% increased (Armour|Evasion|(maximum )?Energy)/.test(l.text) ? "% " : ""}${STAT_LABELS[l.key]}`
          : l.els.length === 3
            ? "All elemental res"
            : shortLine(l.text),
    )
    .join(" and ");

const aimMod = (m: Mod): AimMod => ({
  id: idOf(m),
  side: m.side,
  level: m.level,
  label: labelOf(m),
  shown: m.lines.map((l) => l.text),
  lines: m.lines,
});

const isWeapon = (base: string) => !NOT_WEAPON.test(kindOf(base) ?? "Ring");
export function modsOn(base: string, itemClass: string): Mod[] {
  const at = setAtOf(base);
  return at == null ? [] : landing(at, itemClass, isWeapon(base));
}

/** Which mods of the tables these lines are, the best tier they reach */
export function aimMods(
  base: string,
  itemClass: string,
  lines: string[],
): AimMods {
  const left = lines.map((line) => ({ line, ...rangesOf(line) }));
  const all = modsOn(base, itemClass).map((m) => ({
    m,
    lines: m.lines.map((l) => rangesOf(l.text)),
  }));
  const out: AimMod[] = [];
  const free = (side: Side) => out.filter((m) => m.side === side).length < 3;
  // mods with two lines first, but only when both numbers are what they roll
  for (const both of [true, false]) {
    for (const own of [...left]) {
      if (!left.includes(own)) continue;
      const fits = all
        .filter(
          (a) =>
            a.lines.length > 1 === both &&
            free(a.m.side) &&
            !out.some((o) => clash(groupOf(o), a.m.group)),
        )
        .flatMap((a) => {
          const used = a.lines.map((l) =>
            left.find(
              (x) =>
                x.ref === l.ref &&
                x.lo >= l.lo - 0.51 &&
                (!both || x.lo <= l.hi + 0.51),
            ),
          );
          return used.includes(own) && used.every((x) => x)
            ? [{ m: a.m, used: used as typeof left }]
            : [];
        })
        .sort((a, b) => b.m.level - a.m.level);
      if (!fits.length) continue;
      out.push(aimMod(fits[0].m));
      for (const x of fits[0].used) left.splice(left.indexOf(x), 1);
    }
  }
  return { mods: out, rest: left.map((x) => x.line) };
}

/** Those of the lines that only an Abyss bone brings, with the omen that asks for
 * them, and the ones nothing brings */
export function fromBones(
  base: string,
  lines: string[],
): {
  bones: Array<{
    line: string;
    /** the mod's lines with their ranges */ mod: string;
    lord: string;
    omen: string | null;
  }>;
  none: string[];
} {
  const all = boneMods(base, 100).map((m) => ({
    m,
    refs: m.lines.map((l) => rangesOf(l).ref),
  }));
  const bones: ReturnType<typeof fromBones>["bones"] = [];
  const none: string[] = [];
  for (const line of lines) {
    const { ref } = rangesOf(line);
    const hit = all.find((a) => a.refs.includes(ref));
    if (hit)
      bones.push({
        line,
        mod: hit.m.lines.join("\n"),
        lord: hit.m.lord,
        omen: hit.m.omen,
      });
    else none.push(line);
  }
  return { bones, none };
}

/** Every mod the base can have, one entry a kind with its tiers, best tier first */
export interface Choice {
  id: string;
  side: Side;
  label: string;
  tiers: AimMod[];
}
export function choicesFor(base: string, itemClass: string): Choice[] {
  const out = new Map<string, Choice>();
  for (const m of modsOn(base, itemClass)) {
    const id = idOf(m);
    const had = out.get(id);
    if (had) had.tiers.push(aimMod(m));
    else
      out.set(id, { id, side: m.side, label: labelOf(m), tiers: [aimMod(m)] });
  }
  const list = [...out.values()];
  for (const c of list) c.tiers.sort((a, b) => b.level - a.level);
  return list.sort((a, b) => a.label.localeCompare(b.label));
}

const ONE_ELEMENT =
  /to Level of all (Fire|Cold|Lightning|Chaos|Physical) .*Skills/;
/** The six mods that fit you best, one at a time, each counting on those before it */
export function bestFor(
  base: string,
  itemClass: string,
  itemLevel: number,
  cfg: Pick<GloamConfig, "weights" | "useCaps">,
  /** your resistances without this piece's own mods */
  res: Partial<Record<Element, number>>,
): AimMod[] {
  const { vec, worth } = fitWorth(cfg, res, []);
  const tops = new Map<string, Mod>();
  for (const m of modsOn(base, itemClass)) {
    // which element you play is not in your priorities, so that one is yours to pick
    if (m.lines.some((l) => ONE_ELEMENT.test(l.text))) continue;
    const had = tops.get(idOf(m));
    if (m.level <= itemLevel && (!had || m.level > had.level))
      tops.set(idOf(m), m);
  }
  const pool = [...tops.values()].map((m) => ({
    m,
    piece: { side: m.side, group: m.group, level: m.level, v: vec(m.lines) },
  }));
  const got: typeof pool = [];
  for (let n = 0; n < 6; n += 1) {
    const now = worth(got.map((g) => g.piece));
    const best = pool
      .filter(
        (p) =>
          !got.some((g) => clash(g.m.group, p.m.group)) &&
          got.filter((g) => g.m.side === p.m.side).length < 3,
      )
      .map((p) => ({
        p,
        gain: worth([...got.map((g) => g.piece), p.piece]) - now,
      }))
      .sort((a, b) => b.gain - a.gain)[0];
    // a filler you hardly want makes the piece harder to get for nothing
    if (!best || best.gain < 1.2) break;
    got.push(best.p);
  }
  return got.map((g) => aimMod(g.m));
}

/** One step on the way up: how many of the mods, and how good they have to be */
export interface Rung {
  id: "good" | "best";
  need: number;
  /** a tier counts from this share of its modifier level */
  share: number;
}
/** None for a piece with fewer than two mods the tables know */
export function rungsFor(mods: AimMod[]): Rung[] {
  const n = mods.length;
  if (n < 2) return [];
  const good = Math.max(2, Math.ceil(n * 0.6));
  return [
    ...(good < n || n === 2
      ? [{ id: "good" as const, need: Math.min(good, n), share: 0.6 }]
      : []),
    { id: "best", need: n, share: 1 },
  ];
}
const floorOf = (m: AimMod, r: Rung) => Math.floor(m.level * r.share);

/** The lowest tier that still counts for a rung */
export function leastOf(m: AimMod, r: Rung, choices: Choice[]): AimMod {
  const tiers = choices.find((c) => c.id === m.id)?.tiers ?? [];
  return tiers.filter((t) => t.level >= floorOf(m, r)).at(-1) ?? m;
}
/** How many of the mods you are after these lines have */
export function hitsIn(
  mods: AimMod[],
  r: Rung,
  base: string,
  itemClass: string,
  lines: string[],
): AimMod[] {
  const has = aimMods(base, itemClass, lines).mods;
  return mods.filter((m) =>
    has.some((h) => h.id === m.id && h.level >= floorOf(m, r)),
  );
}

/** One way it can end, and what to do then */
export interface End {
  /** how many of your mods it has */
  has: number;
  /** 0-1, how often a try ends like this */
  often: number;
  do: "stop" | "on" | "bin";
  /** what to use when it still pays to go on */
  plan: CraftPlan | null;
  /** going on is worth this much, in exalted: sell it when a check says more */
  hold: number;
}
export interface Craft {
  ways: ScratchPlan[];
  route: Route;
  ends: End[];
  /** bases it takes half of the time, and four times in five */
  tries: { half: number; most: number };
  /** what those four in five cost at most, in exalted: where to stop */
  stopAt: number;
}

export interface From {
  /** the ones of your mods it has, for an item that is half done */
  has: AimMod[];
}
/** From a white base, or from a half-done one, to `rung` */
export function craftToward(
  base: string,
  itemClass: string,
  itemLevel: number,
  mods: AimMod[],
  rung: Rung,
  priceOf: (name: string) => number | null,
  basePrice: number,
  from?: From,
): Craft | null {
  const at = setAtOf(base);
  if (at == null || !mods.length) return null;
  const weapon = isWeapon(base);
  const all = landing(at, itemClass, weapon);
  const floors = new Map(mods.map((m) => [m.id, floorOf(m, rung)]));
  const tools = toolsFor(
    at,
    all,
    itemLevel,
    (_, m) => [
      m.level >= (floors.get(idOf(m)) ?? Infinity) ? 1 : 0,
      0,
      0,
      0,
      0,
    ],
    priceOf,
    itemClass,
    weapon,
  );
  let last: Piece[] = [];
  const score = (list: Piece[]) => {
    last = list;
    return list.reduce((a, m) => a + m.v[0], 0);
  };
  const start: Start = {
    rarity: from ? "rare" : "normal",
    itemLevel,
    mods: (from?.has ?? []).map((m) => ({
      side: m.side,
      group: groupOf(m),
      level: m.level,
      v: [1, 0, 0, 0, 0],
    })),
  };
  const goal = rung.need;
  const total = (o: { chance: number; cost: number }) =>
    o.chance ? (o.cost + basePrice) / o.chance : Infinity;
  const ways = waysFrom(start, tools, score);
  const tried = pickWay(
    ways,
    (w, runs) => play(w, start, score, goal, runs),
    (o) => -total(o),
  ).filter((t) => t.chance >= 0.005);
  const first = tried[0];
  if (!first) return null;
  const all$ = total(first);

  // how the tries end that miss, by what they have, and whether to go on from there
  const RUNS = 3000;
  const ended = new Map<number, { n: number; some: Piece[][] }>();
  play(first.way, start, score, goal, RUNS, (value) => {
    const k = Math.min(goal, Math.round(value));
    const e = ended.get(k) ?? { n: 0, some: [] };
    e.n += 1;
    if (e.some.length < 3) e.some.push(last.slice());
    ended.set(k, e);
    return 0;
  });
  const ends = [...ended]
    .map(([has, { n, some }]): End => {
      const often = n / RUNS;
      if (has >= goal)
        return { has, often, do: "stop", plan: null, hold: Infinity };
      const next = some.flatMap((list) => {
        const here: Start = { rarity: "rare", itemLevel, mods: list };
        const worth = (o: { chance: number; cost: number }) =>
          o.chance * all$ - o.cost;
        const best = waysFrom(here, tools, score)
          .map((way) => ({
            way,
            net: worth(play(way, here, score, goal, 80)),
          }))
          .sort((a, b) => b.net - a.net)
          .slice(0, 4)
          .map(({ way }) => {
            const o = play(way, here, score, goal, 800);
            return { way, ...o, net: worth(o) };
          })
          .sort((a, b) => b.net - a.net)[0];
        return best && best.chance >= 0.02 && best.net > basePrice
          ? [best]
          : [];
      });
      // most of the samples have to agree, else a lucky one speaks for all
      if (next.length * 2 <= some.length)
        return { has, often, do: "bin", plan: null, hold: basePrice };
      const mid = next.sort((a, b) => a.net - b.net)[
        Math.floor((next.length - 1) / 2)
      ];
      return { has, often, do: "on", plan: planOf(mid), hold: mid.net };
    })
    .sort((a, b) => b.has - a.has);
  const tries = (luck: number) =>
    first.chance >= 0.995
      ? 1
      : Math.ceil(Math.log(1 - luck) / Math.log(1 - first.chance));
  const most = tries(0.8);
  return {
    route: routeOf(
      from ? "half" : "aim",
      first,
      ways,
      start,
      tools,
      score,
      goal,
      all$,
      all$,
      (o) => o.chance * all$ - o.cost,
    ),
    ends,
    tries: { half: tries(0.5), most },
    stopAt: most * (first.cost + basePrice),
    ways: [planOf(first), ...otherWays(tried)].map((p) => ({
      steps: p.steps,
      chance: p.chance,
      worse: p.worse,
      cost: p.cost,
      most: p.most,
      total: (p.cost + basePrice) / p.chance,
    })),
  };
}

/**
 * An item one mod short, to buy and finish: the mod left out is the one that lands
 * most easily, since the hard ones are what you pay for.
 */
export function halfDone(
  base: string,
  itemClass: string,
  itemLevel: number,
  mods: AimMod[],
  rung: Rung,
  priceOf: (name: string) => number | null,
): { has: AimMod[]; missing: AimMod[]; craft: Craft } | null {
  if (rung.need < 3) return null;
  const pool = poolFor(modsOn(base, itemClass), itemLevel, 0);
  const eases = (m: AimMod) =>
    oftenIn(
      pool.filter((p) => idOf(p) === m.id && p.level >= floorOf(m, rung)),
    ) / Math.max(1, oftenIn(pool.filter((p) => p.side === m.side)));
  const byEase = [...mods].sort((a, b) => eases(a) - eases(b));
  const has = byEase.slice(0, rung.need - 1);
  const craft = craftToward(
    base,
    itemClass,
    itemLevel,
    mods,
    rung,
    priceOf,
    0,
    { has },
  );
  return craft && { has, missing: byEase.slice(rung.need - 1), craft };
}

/** What on this piece keeps a mod of that group off: its line, or nothing. An item
 * holds one mod of each family. */
export function keptOff(
  base: string,
  itemClass: string,
  text: string,
): (group: string) => string | undefined {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\(-?[\d.]+-[-\d.]+\)| \(\w+\)$/g, "").trim());
  const { mods } = aimMods(base, itemClass, lines);
  return (group) => {
    const by = mods.find((m) => clash(groupOf(m), group));
    if (!by) return undefined;
    const ref = rangesOf(by.shown[0]).ref;
    return lines.find((l) => rangesOf(l).ref === ref);
  };
}
