// The cheapest mix of new pieces and runes that reaches your resistance goals.
// Works on listings you searched for and on rune prices, nothing else.
import { goalOf } from "./suggest";
import { Element, ELEMENTS, RES_CAP, WornItem } from "./config";
import { fitOf, RES_KEY, resOf, STAT_LABELS } from "./build";

export type Res = Record<Element, number>;
export type SomeRes = Partial<Res>;

export interface RuneKind {
  name: string;
  gives: SomeRes;
  level: number;
}
/**
 * What goes in armour sockets, from Path of Building's ModRunes.lua for 1.0.
 * All of them may go in uniques and corrupted pieces too.
 */
export const RES_RUNES: RuneKind[] = [
  ...(
    [
      ["Glacial", "cold"],
      ["Storm", "lightning"],
      ["Desert", "fire"],
    ] as const
  ).flatMap(([name, el]) =>
    (
      [
        ["Lesser ", 10, 0],
        ["", 14, 15],
        ["Greater ", 18, 30],
        ["Perfect ", 22, 50],
      ] as const
    ).map(([size, value, level]) => ({
      name: `${size}${name} Rune`,
      gives: { [el]: value } as SomeRes,
      level,
    })),
  ),
  { name: "Soul Core of Tacati", gives: { chaos: 13 }, level: 0 },
  {
    name: "Soul Core of Citaqualotl",
    gives: { cold: 6, lightning: 6, fire: 6 },
    level: 0,
  },
];
export const SOCKET_ORB = "Artificer's Orb";

/** slots a cheap rare can fill, and the trade search that serves them */
export const PLAN_SLOTS = [
  "Helmet",
  "Body armour",
  "Gloves",
  "Boots",
  "Amulet",
  "Belt",
  "Left ring",
  "Right ring",
];
const ARMOUR = new Set(["Helmet", "Body armour", "Gloves", "Boots"]);

/** A listing that could go in a slot */
export interface Piece {
  id: string;
  name: string;
  base: string;
  price: string;
  ex: number;
  seller: string;
  listed: string;
  link: string;
  lines: string[];
  /** its runes counted in */
  res: SomeRes;
  mods: WornItem["mods"];
  emptySockets: number;
  /** as copied, for the damage engine */
  text?: string;
}

export interface PlanInput {
  res: Res;
  worn: WornItem[];
  /** without an import a missing slot may only mean it was never saved */
  wholeCharacter: boolean;
  level: number;
  weights: Record<string, number>;
  budgetEx: number;
  /** attribute points above what your gear and gems ask for, below 0 when short */
  spare?: Partial<Record<"str" | "dex" | "int", number>>;
  pieces: Record<string, Piece[]>;
  /** in exalted, null when there is no price */
  priceOf: (name: string) => number | null;
}

export interface PlanStep {
  slot: string;
  buy: Piece | null;
  /** what the piece you wear has and this one lacks */
  lose: Array<{
    label: string;
    /** something you use would switch off without it */
    needed: boolean;
  }>;
  runes: Array<{ name: string; ex: number }>;
  /** sockets to add first */
  addSockets: number;
  ex: number;
}
export interface GearPlan {
  steps: PlanStep[];
  ex: number;
  after: Res;
  /** still short of the goal */
  short: Array<{ el: Element; by: number }>;
}
export interface GearPlans {
  best: GearPlan;
  /** most of the way for half the money or less */
  cheaper: GearPlan | null;
}

const at = (r: SomeRes, el: Element) => r[el] ?? 0;
const contribution = (w: WornItem | undefined): SomeRes => {
  const out: SomeRes = {};
  if (!w) return out;
  for (const el of ELEMENTS) {
    out[el] = resOf(w.mods, el) + at(w.runes ?? {}, el);
  }
  return out;
};

interface Option {
  step: PlanStep | null;
  /** the options it is made of */
  parts: [Option, Option] | null;
  /** resistance it adds, in the order of ELEMENTS */
  add: number[];
  ex: number;
  /** price plus something for what you give up, so that a tie keeps your stats */
  felt: number;
}

/** The gear mods that are not resistances, as points of the build's fit */
const otherFit = (mods: WornItem["mods"], weights: Record<string, number>) =>
  fitOf(
    mods.filter((m) => !m.els.length),
    weights,
    {},
    false,
  );

function loses(
  worn: WornItem | undefined,
  piece: Piece,
  spare: PlanInput["spare"] = {},
): Array<{ label: string; needed: boolean }> {
  if (!worn) return [];
  const sum = (mods: WornItem["mods"], key: string) =>
    mods.reduce((n, m) => (m.key === key ? n + m.value : n), 0);
  const keys = new Set(
    worn.mods.flatMap((m) => (m.key && !m.els.length ? [m.key] : [])),
  );
  return [...keys].flatMap((key) => {
    const had = sum(worn.mods, key);
    const now = sum(piece.mods, key);
    if (now >= had) return [];
    const label = STAT_LABELS[key].toLowerCase();
    const left = spare[key as "str"];
    return [
      {
        label: now ? `some ${label}` : label,
        needed: left != null && had - now > left,
      },
    ];
  });
}

/** Every way to fill the free sockets that is worth considering */
function fills(
  sockets: number,
  addable: number,
  input: PlanInput,
): Array<{ add: SomeRes; runes: PlanStep["runes"]; added: number }> {
  const orb = input.priceOf(SOCKET_ORB);
  const kinds = RES_RUNES.flatMap((r) => {
    const ex = r.level > input.level ? null : input.priceOf(r.name);
    return ex == null ? [] : [{ ...r, ex }];
  }).filter(
    // a dearer rune that gives no more is never the answer
    (r, _, all) =>
      !all.some(
        (o) =>
          o !== r &&
          ELEMENTS.every((el) => at(o.gives, el) >= at(r.gives, el)) &&
          (o.ex < r.ex ||
            (o.ex === r.ex &&
              ELEMENTS.some((el) => at(o.gives, el) > at(r.gives, el)))),
      ),
  );
  let row: ReturnType<typeof fills> = [{ add: {}, runes: [], added: 0 }];
  const all = [...row];
  const most = Math.min(4, sockets + (orb == null ? 0 : addable));
  for (let n = 0; n < most; n++) {
    const next: typeof row = [];
    for (const f of row) {
      const last = f.runes.at(-1)?.name;
      const from = last ? kinds.findIndex((k) => k.name === last) : 0;
      for (const k of kinds.slice(from)) {
        next.push({
          add: Object.fromEntries(
            ELEMENTS.map((el) => [el, at(f.add, el) + at(k.gives, el)]),
          ),
          runes: [...f.runes, { name: k.name, ex: k.ex }],
          added: Math.max(0, n + 1 - sockets),
        });
      }
    }
    row = next;
    all.push(...row);
  }
  return all;
}

export function planGear(input: PlanInput): GearPlans {
  const { res, budgetEx } = input;
  const target = {} as Res;
  const floor = {} as Res;
  for (const el of ELEMENTS) {
    target[el] = goalOf(el);
    // never worse than now, or than the goal when you are past it
    floor[el] = Math.min(res[el], target[el]);
  }
  const worn = new Map(input.worn.map((w) => [w.slot, w]));
  const orb = input.priceOf(SOCKET_ORB) ?? 0;
  // a point of fit given up weighs like this much of the budget
  const point = budgetEx / 20;

  const rest: Res = { ...res };
  const optionsOf = (slot: string): Option[] => {
    const item = worn.get(slot);
    const has = contribution(item);
    for (const el of ELEMENTS) rest[el] -= at(has, el);
    const own = otherFit(item?.mods ?? [], input.weights);
    const out: Option[] = [];
    const put = (
      add: SomeRes,
      piece: Piece | null,
      sockets: number,
      addable: number,
    ) => {
      const lose = piece ? loses(item, piece, input.spare) : [];
      const lost = piece ? own - otherFit(piece.mods, input.weights) : 0;
      // losing an attribute you need costs far more than its fit says
      const trouble = lose.some((l) => l.needed) ? 5 : 0;
      for (const f of fills(sockets, addable, input)) {
        const ex =
          (piece?.ex ?? 0) +
          f.runes.reduce((n, r) => n + r.ex, 0) +
          f.added * orb;
        if (ex > budgetEx) continue;
        out.push({
          ex,
          felt: ex + point * (trouble + (lost > 0 ? lost : lost * 0.1)),
          add: ELEMENTS.map((el) => at(add, el) + at(f.add, el)),
          parts: null,
          step:
            piece || f.runes.length
              ? {
                  slot,
                  buy: piece,
                  lose,
                  runes: f.runes,
                  addSockets: f.added,
                  ex,
                }
              : null,
        });
      }
    };
    const s = ARMOUR.has(slot) ? item?.sockets : undefined;
    put(
      has,
      null,
      s?.empty ?? 0,
      s && !item!.corrupted ? Math.max(0, s.max - s.current) : 0,
    );
    // uniques are worn on purpose
    if (item ? item.rarity !== "Unique" : input.wholeCharacter) {
      for (const p of input.pieces[slot] ?? []) {
        put(p.res, p, ARMOUR.has(slot) ? p.emptySockets : 0, 0);
      }
    }
    return trim(out, 1500);
  };

  const groups: Option[][] = [];
  for (const slot of PLAN_SLOTS.filter((s) => !s.endsWith("ring"))) {
    groups.push(optionsOf(slot));
  }
  // both rings together: one listing can't go on both hands
  const left = optionsOf("Left ring");
  const right = optionsOf("Right ring");
  groups.push(
    trim(
      left.flatMap((a) =>
        right.flatMap((b) => {
          const id = a.step?.buy?.id;
          if (id && id === b.step?.buy?.id) return [];
          if (a.ex + b.ex > budgetEx) return [];
          return [join(a, b)];
        }),
      ),
      3000,
    ),
  );

  // past the goal nothing counts, and then far fewer mixes differ
  const room = ELEMENTS.map((el) => target[el] - rest[el]);
  const cap = (o: Option) => {
    o.add = o.add.map((n, i) => Math.min(n, room[i]));
    return o;
  };
  /** how far off the goals, the ones you need most counting most */
  const heed = ELEMENTS.map(
    (el) => ((input.weights[RES_KEY[el]] ?? 1) + 0.5) * (RES_CAP / goalOf(el)),
  );
  const missing = ({ add }: Option) =>
    add.reduce((n, x, i) => n + Math.max(0, room[i] - x) * heed[i], 0);
  const now = ELEMENTS.reduce(
    (n, el, i) => n + Math.max(0, target[el] - res[el]) * heed[i],
    0,
  );

  let states: Option[] = [
    { step: null, parts: null, add: [0, 0, 0, 0], ex: 0, felt: 0 },
  ];
  for (const raw of groups) {
    const group = trim(raw.map(cap), 300, missing);
    const seen = new Map<number, Option[]>();
    for (const s of states) {
      for (const o of group) {
        const ex = s.ex + o.ex;
        if (ex > budgetEx) continue;
        const felt = s.felt + o.felt;
        let key = 0;
        const add = [0, 0, 0, 0];
        for (let i = 0; i < 4; i++) {
          add[i] = Math.min(s.add[i] + o.add[i], room[i]);
          key = key * 1024 + Math.round(add[i]) + 512;
        }
        const same = seen.get(key);
        if (same?.some((x) => x.ex <= ex && x.felt <= felt)) continue;
        const next: Option = { step: null, parts: [s, o], add, ex, felt };
        seen.set(key, [
          ...(same ?? []).filter((x) => x.ex < ex || x.felt < felt),
          next,
        ]);
      }
    }
    states = trim([...seen.values()].flat(), 4000, missing);
  }

  const done = states
    .filter((s) =>
      ELEMENTS.every((el, i) => rest[el] + s.add[i] >= floor[el] - 0.5),
    )
    .map((s) => {
      const gap = missing(s);
      // the last few percent are not worth the whole budget
      return { s, gap, score: gap + (0.1 * now * s.felt) / budgetEx };
    })
    .sort((a, b) => a.score - b.score || a.s.felt - b.s.felt);
  const finish = (o: Option): GearPlan => {
    const { ex } = o;
    const steps = stepsOf(o);
    const after = { ...res };
    for (const step of steps) {
      const had = contribution(worn.get(step.slot));
      for (const el of ELEMENTS) {
        if (step.buy) after[el] += at(step.buy.res, el) - at(had, el);
        for (const r of step.runes) {
          const kind = RES_RUNES.find((k) => k.name === r.name)!;
          after[el] += at(kind.gives, el);
        }
      }
    }
    for (const el of ELEMENTS) after[el] = Math.round(after[el]);
    return {
      steps,
      ex,
      after,
      short: ELEMENTS.flatMap((el) =>
        after[el] < target[el] ? [{ el, by: target[el] - after[el] }] : [],
      ),
    };
  };
  const top = done[0]?.s ?? {
    step: null,
    parts: null,
    add: [],
    ex: 0,
    felt: 0,
  };
  const best = finish(top);
  const gained = now - (done[0]?.gap ?? now);
  const half = done
    .filter(
      (d) => d.s.ex <= top.ex / 2 && d.s.ex > 0 && now - d.gap >= gained * 0.6,
    )
    .at(0);
  return { best, cheaper: half ? finish(half.s) : null };
}

const join = (a: Option, b: Option): Option => ({
  step: null,
  parts: [a, b],
  ex: a.ex + b.ex,
  felt: a.felt + b.felt,
  add: a.add.map((n, i) => n + b.add[i]),
});
const stepsOf = (o: Option): PlanStep[] =>
  o.parts ? o.parts.flatMap(stepsOf) : o.step ? [o.step] : [];

/** Leaves out whatever another option beats in every way, then the least promising */
function trim(
  list: Option[],
  most: number,
  gap: (o: Option) => number = ({ add }) => -add.reduce((n, x) => n + x, 0),
): Option[] {
  const thin = (from: Option[]) => {
    const kept: Option[] = [];
    next: for (const o of from) {
      for (const k of kept) {
        if (
          k.ex <= o.ex &&
          k.add[0] >= o.add[0] &&
          k.add[1] >= o.add[1] &&
          k.add[2] >= o.add[2] &&
          k.add[3] >= o.add[3]
        )
          continue next;
      }
      kept.push(o);
    }
    return kept;
  };
  // first within each price band, so that the long comparison stays short
  const width = Math.max(...list.map((k) => k.ex), 0) / 20 || 1;
  const bands = Map.groupBy(list, (k) => Math.floor(k.ex / width));
  const each = Math.ceil(most / bands.size);
  const best = [...bands.values()].flatMap((band) => {
    const ranked = band
      .map((k) => ({ k, gap: gap(k) }))
      .sort((a, b) => a.gap - b.gap || a.k.felt - b.k.felt)
      .slice(0, each * 6)
      .map(({ k }) => k);
    const good = new Set(thin([...ranked].sort(byFelt)));
    return ranked.filter((k) => good.has(k)).slice(0, each);
  });
  return thin(best.sort(byFelt));
}
const byFelt = (a: Option, b: Option) => a.felt - b.felt || a.ex - b.ex;
