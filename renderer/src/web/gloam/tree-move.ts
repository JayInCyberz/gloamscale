// Points of your own tree that do little where they are, and where they would do more.
// Which ones do little is for the damage engine to say; this finds what can go without
// cutting the tree, and puts both sides together.
import type { TreeSpec } from "./config";
import {
  classOf,
  connected,
  describe,
  lanesOf,
  NearPoint,
  startOf,
  TreeData,
} from "./tree";

/** What you can lose of each attribute, null when nobody knows */
export type Spare = Record<"str" | "dex" | "int", number | null>;

/** Points that can go together: one and everything that hangs on it alone */
export interface Cut {
  ids: number[];
  /** the attributes that go with them */
  attrs: Record<keyof Spare, number>;
}

/**
 * The only lines that the numbers for damage and survival cover in full. A point with
 * any other is left alone: that it adds nothing to those doesn't mean it does nothing.
 */
const COVERED = [
  /^\d+% increased (Physical |Fire |Cold |Lightning |Elemental |Chaos |Spell |Projectile |Melee |Attack |Area |Attack Area |Spell Area )?Damage( with [A-Z][\w ]+)?$/,
  /^\d+% increased (Attack|Cast|Skill) Speed( with [A-Z][\w ]+)?$/,
  /^\d+% increased Critical (Hit Chance|Damage Bonus|Spell Damage Bonus)( for (Attacks|Spells))?( with [A-Z][\w ]+)?$/,
  /^Damage Penetrates \d+% (Fire|Cold|Lightning|Elemental) Resistances?$/,
  /^\d+% increased (maximum Life|maximum Energy Shield|Evasion Rating|Armour|Armour and Evasion Rating|Accuracy Rating)$/,
  /^Gain Deflection Rating equal to \d+% of Evasion Rating$/,
  /^\+\d+% to (Fire|Cold|Lightning|Chaos|all Elemental)( and (Fire|Cold|Lightning|Chaos))? Resistances?$/,
  /^\+\d+ to (maximum Life|maximum Energy Shield|Strength|Dexterity|Intelligence|all Attributes)$/,
];
/** counts only in some moments */
const AT_TIMES = /\b(against|while|if|when|Ambushing)\b/i;
export const covered = (stats: string[]) =>
  stats.every((l) => COVERED.some((c) => c.test(l)) && !AT_TIMES.test(l));

const KEYS = { str: "Strength", dex: "Dexterity", int: "Intelligence" };
const attrsIn = (stats: string[]): Cut["attrs"] => {
  const sum = (name: string) =>
    stats.reduce((a, l) => {
      const n = /^\+(\d+) to (.+)$/.exec(l);
      return n && (n[2].includes(name) || /all Attributes/i.test(n[2]))
        ? a + Number(n[1])
        : a;
    }, 0);
  return {
    str: sum(KEYS.str),
    dex: sum(KEYS.dex),
    int: sum(KEYS.int),
  };
};

/** your points for both weapon sets, and everything that isn't to be touched */
function own(data: TreeData, mine: TreeSpec) {
  const who = classOf(data, mine);
  const start = startOf(data, who.name);
  const lanes = lanesOf(mine);
  for (const id of [...lanes.keys()]) {
    const n = data.nodes.get(id);
    if (!n || n.ascendancy || n.free || n.kind === "s") lanes.delete(id);
  }
  return { who, lanes, from: new Set(start == null ? [] : [start]) };
}
const fits = (attrs: Cut["attrs"], spare: Spare) =>
  (["str", "dex", "int"] as const).every(
    (k) => !attrs[k] || (spare[k] ?? 0) >= attrs[k],
  );

/** What can go without cutting anything else off or missing an attribute for it */
export function cutsOf(
  data: TreeData,
  mine: TreeSpec,
  spare: Spare,
  most = 6,
): Cut[] {
  const { who, lanes, from } = own(data, mine);
  const all = connected(data, from, lanes);
  const out = new Map<string, Cut>();
  for (const [id, lane] of lanes) {
    if (lane || !all.has(id)) continue;
    const rest = new Map(lanes);
    rest.delete(id);
    const left = connected(data, from, rest);
    const ids = [...lanes.keys()].filter((x) => all.has(x) && !left.has(x));
    if (ids.length > most || ids.some((x) => lanes.get(x))) continue;
    const nodes = ids.map((x) => data.nodes.get(x)!);
    const stats = nodes.flatMap((n) => describe(n, who.name, mine).stats);
    // a keystone is how you play, and a socket has a jewel in it
    if (nodes.some((n) => n.kind === "j" || n.kind === "k") || !covered(stats))
      continue;
    const attrs = attrsIn(stats);
    if (!fits(attrs, spare)) continue;
    ids.sort((a, b) => a - b);
    out.set(ids.join(), { ids, attrs });
  }
  return [...out.values()];
}

/** damage and survival, 0.05 = 5% */
export interface Share {
  damage: number;
  survival: number;
}
const NONE: Share = { damage: 0, survival: 0 };
const plus = (a: Share, b: Share): Share => ({
  damage: a.damage + b.damage,
  survival: a.survival + b.survival,
});

/** What you lose with a cut, from what each of its points does for you */
export const lossOf = (cut: Cut, worth: (id: number) => Share): Share =>
  cut.ids.map(worth).reduce(plus, NONE);
const total = (s: Share) => s.damage + s.survival;
/** a move may cost this much of one thing when it brings more of the other */
export const SLACK = 0.005;

export interface Move {
  off: number[];
  on: number[];
  goal: number;
}

/**
 * For the points worth having, the best for each point first, the cheapest others to
 * pay for it, as many as it takes. No point of yours pays twice, and the tree holds
 * together when all of them are done. What it comes to has to be worked out once more.
 */
export function movesFor(
  data: TreeData,
  mine: TreeSpec,
  spare: Spare,
  cuts: Array<{ cut: Cut; loss: Share }>,
  adds: Array<NearPoint & { gain: Share }>,
): Move[] {
  const { lanes, from } = own(data, mine);
  const whole = connected(data, from, lanes);
  const gone = new Set<number>();
  const came = new Set<number>();
  const left = { ...spare };
  const stands = (off: number[], on: number[]) => {
    const now = new Map(lanes);
    for (const id of [...gone, ...off]) now.delete(id);
    for (const id of [...came, ...on]) now.set(id, 0);
    const held = connected(data, from, now);
    return [...now.keys()].every(
      (id) => held.has(id) || (lanes.has(id) && !whole.has(id)),
    );
  };
  const cheap = [...cuts].sort(
    (a, b) =>
      total(a.loss) / a.cut.ids.length - total(b.loss) / b.cut.ids.length,
  );
  interface Part {
    ids: number[];
    attrs: Cut["attrs"];
    loss: Share;
  }
  const out: Move[] = [];
  for (const add of adds) {
    const need = add.path.length;
    /** the cheapest way found to free so many points */
    const best = new Map<number, Part>([
      [0, { ids: [], attrs: { str: 0, dex: 0, int: 0 }, loss: NONE }],
    ]);
    /** how much worse one of the two gets */
    const worse = (l: Share) =>
      Math.max(0, l.damage - add.gain.damage) +
      Math.max(0, l.survival - add.gain.survival);
    const price = (l: Share) => total(l) + 10 * worse(l);
    const open = cheap.filter(({ cut }) => !cut.ids.some((id) => gone.has(id)));
    for (const { cut, loss } of open.slice(0, 40)) {
      for (const [n, p] of [...best].sort((a, b) => b[0] - a[0])) {
        const size = n + cut.ids.length;
        if (n >= need || size > need + 2) continue;
        const sum = plus(p.loss, loss);
        const known = best.get(size);
        if (known && price(sum) >= price(known.loss)) continue;
        if (cut.ids.some((id) => p.ids.includes(id))) continue;
        const ids = [...p.ids, ...cut.ids];
        const attrs = {
          str: p.attrs.str + cut.attrs.str,
          dex: p.attrs.dex + cut.attrs.dex,
          int: p.attrs.int + cut.attrs.int,
        };
        if (!fits(attrs, left) || !stands(ids, add.path)) continue;
        best.set(size, { ids, attrs, loss: sum });
      }
    }
    const pay = [...best]
      .filter(([n]) => n >= need)
      .map(([, p]) => p)
      .sort(
        (a, b) => price(a.loss) - price(b.loss) || a.ids.length - b.ids.length,
      )[0];
    if (!pay || worse(pay.loss) > SLACK || total(add.gain) <= total(pay.loss))
      continue;
    for (const id of pay.ids) gone.add(id);
    for (const id of add.path) came.add(id);
    for (const k of ["str", "dex", "int"] as const) {
      const now = left[k];
      if (now != null) left[k] = now - pay.attrs[k];
    }
    out.push({ off: pay.ids, on: add.path, goal: add.goal });
  }
  return out;
}
