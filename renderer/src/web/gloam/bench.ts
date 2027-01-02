// Plays crafting out: every way to go on from where an item stands, many times
// each, with what the orbs cost today. craft.ts asks the questions, this file
// knows what each currency does.
//
// Rules read on 2026-12-30 from conquestcapped.com (crafting, omens list; 12 and
// 13 Dec 2026), dadsofexile.com/omens (21 Dec 2026) and poe2crafting.com
// (forgemarks, bones, 1.0 changes):
// - Sinistral omens act on prefixes, Dextral ones on suffixes
// - Whittling makes the next Chaos Orb take the mod with the lowest level
// - a bone adds one hidden mod, and you pick one of three at the Well of Souls;
//   Gnawed ones stop at item level 64, Ancient ones give level 40 or higher
// - a Forgemark turns a mod you choose into a random locked one of the same side;
//   once per item, and never on an item that has a locked mod. The plain ones stop
//   at item level 64 like Gnawed bones (poe2db.tw, 1 Jan 2027)
// - a Perfect Essence swaps a random mod for the one it names; an item holds one
//   crafted mod
// How often each mod comes up is not in the game's files. What players counted is
// in craft.json (tools/add-weights.py); the rest is a guess. Nobody
// has counted how often a bone offers one of the mods only bones bring, so they
// count only with the omen that makes sure of one; without it a bone does a little
// better than it says here.

/** Gnawed bones and plain Forgemarks don't work on an item above this level */
export const PLAIN_TO = 64;

export type Side = "p" | "s";

/** what a mod is worth: the plain part, then cold, chaos, lightning and fire */
export type Vec = [number, number, number, number, number];

/** One mod an orb can add, or one that is on the item */
export interface Piece {
  side: Side;
  group: string;
  level: number;
  v: Vec;
  /** fractured: nothing takes it away */
  locked?: boolean;
  /** an essence put it there */
  crafted?: boolean;
  /** a bone put it there */
  bone?: boolean;
  /** the Abyss lord whose mod it is */
  lord?: string;
}

export type Grade = "" | "Greater" | "Perfect";
export const GRADES: Grade[] = ["", "Greater", "Perfect"];
/** Lowest modifier level a Greater or Perfect orb can add */
export const FLOOR = {
  small: { "": 0, "Greater": 44, "Perfect": 70 },
  big: { "": 0, "Greater": 35, "Perfect": 50 },
};
export const called = (grade: Grade, orb: string) =>
  grade ? `${grade} ${orb}` : orb;

export interface Step {
  /** the orb's name as the trade site writes it */
  use: string;
  /** the omen to switch on before each one */
  omen?: string;
  /** most of them this way uses */
  upTo: number;
}

export interface Start {
  rarity: "normal" | "magic" | "rare";
  mods: Piece[];
  itemLevel: number;
  /** some mod on it can't be found in the tables, so "the lowest" is unknown */
  unsure?: boolean;
}

export interface Tools {
  /** what can land with this level floor */
  pool: (floor: number) => Piece[];
  /** essences for a magic item */
  essences: Array<{ name: string; piece: Piece }>;
  /** essences that swap a mod on a rare one */
  swaps: Array<{ name: string; piece: Piece }>;
  /** "Rib", "Jawbone", "Collarbone", null where none fits */
  bone: string | null;
  /** omens that make a bone offer a mod of one Abyss lord, and what those can be */
  lords?: Array<{ omen: string; pool: Piece[] }>;
  /** plain, 35+ and 50+ Forgemark for this kind of item */
  marks: [string, string, string] | null;
  priceOf: (name: string) => number | null;
}

interface State {
  mods: Piece[];
  forged: boolean;
}
type Worth = (mods: Piece[]) => number;
type Dice = () => number;
interface Move {
  /** the step it belongs to */
  at: number;
  price: number;
  /** goes ahead even when the item is good enough: only a rare is finished */
  must?: boolean;
  /** false when it can't be done, and then it costs nothing */
  run: (s: State, dice: Dice, worth: Worth) => boolean;
}
export interface Way {
  steps: Step[];
  moves: Move[];
  most: number;
}

const OMEN: Record<Side, Record<"add" | "chaos" | "bone" | "swap", string>> = {
  p: {
    add: "Omen of Sinistral Exaltation",
    chaos: "Omen of Sinistral Erasure",
    bone: "Omen of Sinistral Necromancy",
    swap: "Omen of Sinistral Crystallisation",
  },
  s: {
    add: "Omen of Dextral Exaltation",
    chaos: "Omen of Dextral Erasure",
    bone: "Omen of Dextral Necromancy",
    swap: "Omen of Dextral Crystallisation",
  },
};
const WHITTLE = "Omen of Whittling";
/** Each makes one of the three a bone offers a mod of that Abyss lord, on weapons
 * and jewellery */
export const LORD_OMENS = {
  Ulaman: "Omen of the Sovereign",
  Amanamu: "Omen of the Liege",
  Kurgal: "Omen of the Blackblooded",
};
/** every omen the ways out can ask for */
export const CRAFT_OMENS = [
  ...Object.values(LORD_OMENS),
  ...Object.values(OMEN.p),
  ...Object.values(OMEN.s),
  WHITTLE,
];

// These run millions of times while a page opens, so they are plain loops
// that make nothing new.
const countOf = (mods: Piece[], side: Side) => {
  let n = 0;
  for (let i = 0; i < mods.length; i += 1) if (mods[i].side === side) n += 1;
  return n;
};
const clashes = (m: Piece, mods: Piece[]) => {
  for (let i = 0; i < mods.length; i += 1)
    if (mods[i].side === m.side && mods[i].group === m.group) return true;
  return false;
};

/** A random mod that fits, or none */
function draw(
  pool: Piece[],
  mods: Piece[],
  cap: number,
  dice: Dice,
  side?: Side,
): Piece | null {
  const noP = side === "s" || countOf(mods, "p") >= cap;
  const noS = side === "p" || countOf(mods, "s") >= cap;
  if (noP && noS) return null;
  // most tries hit at once; look at every one only when they don't
  for (let i = 0; i < 12 && pool.length; i += 1) {
    const m = pool[Math.floor(dice() * pool.length)];
    if (!(m.side === "p" ? noP : noS) && !clashes(m, mods)) return m;
  }
  const can = pool.filter(
    (m) => !(m.side === "p" ? noP : noS) && !clashes(m, mods),
  );
  return can.length ? can[Math.floor(dice() * can.length)] : null;
}

const add =
  (pool: Piece[], cap: number, side?: Side): Move["run"] =>
  (s, dice) => {
    const m = draw(pool, s.mods, cap, dice, side);
    if (!m) return false;
    s.mods.push(m);
    return true;
  };

const bone =
  (pool: Piece[], side?: Side, lord?: Piece[]): Move["run"] =>
  (s, dice, worth) => {
    if (s.mods.some((m) => m.bone)) return false;
    // the side is settled first, then three to pick from
    const first = draw(lord ?? pool, s.mods, 3, dice, side);
    if (!first) return false;
    let best = first;
    const withIt = (m: Piece) => {
      s.mods.push(m);
      const w = worth(s.mods);
      s.mods.pop();
      return w;
    };
    let top = withIt(first);
    for (let i = 0; i < 2; i += 1) {
      const m = draw(pool, s.mods, 3, dice, first.side);
      if (!m) break;
      const w = withIt(m);
      if (w > top) [best, top] = [m, w];
    }
    s.mods.push({ ...best, bone: true });
    return true;
  };

function take(s: State, dice: Dice, which: Side | "lowest" | undefined) {
  const can = s.mods.filter(
    (m) => !m.locked && (which === "lowest" || !which || m.side === which),
  );
  if (!can.length) return false;
  const out =
    which === "lowest"
      ? can.reduce((a, b) => (b.level < a.level ? b : a))
      : can[Math.floor(dice() * can.length)];
  s.mods.splice(s.mods.indexOf(out), 1);
  return true;
}

const chaos =
  (pool: Piece[], which?: Side | "lowest"): Move["run"] =>
  (s, dice) => {
    if (!take(s, dice, which)) return false;
    const m = draw(pool, s.mods, 3, dice);
    if (m) s.mods.push(m);
    return true;
  };

const swap =
  (piece: Piece, side?: Side): Move["run"] =>
  (s, dice) => {
    if (
      s.mods.some((m) => m.crafted || m.group === piece.group) ||
      // the new one needs a spot on its own side
      (countOf(s.mods, piece.side) >= 3 && side !== piece.side)
    )
      return false;
    if (!take(s, dice, side)) return false;
    s.mods.push({ ...piece, crafted: true });
    return true;
  };

/** Marks the mods that do least, all at once: an item is reforged only once */
const forge =
  (pool: Piece[], n: number): Move["run"] =>
  (s, dice, worth) => {
    if (s.forged || s.mods.some((m) => m.locked)) return false;
    const all = worth(s.mods);
    const bad = weakest(s.mods, worth, all).slice(0, n);
    if (bad.length < n) return false;
    for (const m of bad) {
      s.mods.splice(s.mods.indexOf(m), 1);
      const got = draw(pool, s.mods, 3, dice, m.side);
      if (got) s.mods.push({ ...got, locked: true });
    }
    s.forged = true;
    return true;
  };

const weakest = (mods: Piece[], worth: Worth, all: number) =>
  mods
    .map((m) => ({ m, gives: all - worth(mods.filter((o) => o !== m)) }))
    .sort((a, b) => a.gives - b.gives)
    .map((x) => x.m);

/** Every way worth playing out from here */
export function waysFrom(start: Start, tools: Tools, worth: Worth): Way[] {
  const out: Way[] = [];
  type Part = {
    use: string;
    omen?: string;
    n: number;
    must?: boolean;
    run: Move["run"];
  };
  /** left out when a price is missing: a way with a hidden cost is no way */
  const way = (parts: Part[]) => {
    const used = parts.filter((p) => p.n > 0);
    if (!used.length) return;
    const costs = used.map((p) => {
      const orb = tools.priceOf(p.use);
      const omen = p.omen ? tools.priceOf(p.omen) : 0;
      return orb == null || omen == null ? null : orb + omen;
    });
    if (costs.some((c) => c == null)) return;
    out.push({
      steps: used.map(({ use, omen, n }) => ({
        use,
        upTo: n,
        ...(omen && { omen }),
      })),
      moves: used.flatMap((p, i) =>
        Array.from({ length: p.n }, () => ({
          at: i,
          price: costs[i]!,
          run: p.run,
          ...(p.must && { must: true }),
        })),
      ),
      most: used.reduce((a, p, i) => a + p.n * costs[i]!, 0),
    });
  };
  const now = worth(start.mods);
  // the pool holds a common mod many times over
  const kinds = [...new Set(tools.pool(0))];
  /** a side is only worth an omen when something good can still land there */
  const sideHas = (side: Side, mods: Piece[]) =>
    kinds.some(
      (m) =>
        m.side === side &&
        !mods.some((o) => o.side === side && o.group === m.group) &&
        worth([...mods, m]) - now >= 1,
    );
  const sides = (mods: Piece[]) =>
    (["p", "s"] as const).filter((x) => sideHas(x, mods));

  const exalt = (g: Grade, n: number, side?: Side): Part => ({
    use: called(g, "Exalted Orb"),
    omen: side && OMEN[side].add,
    n,
    run: add(tools.pool(FLOOR.big[g]), 3, side),
  });
  const bones = (sidesOpen: Side[]): Part[] => {
    if (!tools.bone || start.mods.some((m) => m.bone)) return [];
    const kinds: Array<[string, number]> = [
      ...(start.itemLevel <= PLAIN_TO
        ? [["Gnawed", 0] as [string, number]]
        : []),
      ["Preserved", 0],
      ["Ancient", 40],
    ];
    const lords = (tools.lords ?? []).filter(({ pool }) =>
      pool.some((m) => worth([...start.mods, m]) - now >= 1),
    );
    return kinds.flatMap(([kind, floor]) => [
      ...[undefined, ...sidesOpen].map((side) => ({
        use: `${kind} ${tools.bone}`,
        omen: side && OMEN[side].bone,
        n: 1,
        run: bone(tools.pool(floor), side),
      })),
      // the floor of an Ancient one is no help to a lord's mod
      ...(kind === "Preserved" ? lords : []).map(({ omen, pool }) => ({
        use: `${kind} ${tools.bone}`,
        omen,
        n: 1,
        run: bone(tools.pool(floor), undefined, pool),
      })),
    ]);
  };

  if (start.rarity === "rare") {
    const open = {
      p: 3 - countOf(start.mods, "p"),
      s: 3 - countOf(start.mods, "s"),
    };
    const free = Math.max(0, open.p) + Math.max(0, open.s);
    const good = sides(start.mods).filter((x) => open[x] > 0);
    if (free) {
      const picks = [undefined, ...good];
      const last = bones(good);
      for (const b of last) way([b]);
      for (const g of GRADES) {
        for (const side of picks) {
          const room = side ? open[side] : free;
          for (let n = 1; n <= room; n += 1) {
            way([exalt(g, n, side)]);
            if (n < free) for (const b of last) way([b, exalt(g, n, side)]);
          }
        }
      }
      // one side at a time, the emptier one first
      if (good.length === 2) {
        for (const g of GRADES) {
          way([exalt(g, open.p, "p"), exalt(g, open.s, "s")]);
        }
      }
    } else {
      for (const g of GRADES) {
        const use = called(g, "Chaos Orb");
        const pool = tools.pool(FLOOR.big[g]);
        for (const n of [1, 2, 3]) {
          way([{ use, n, run: chaos(pool) }]);
          if (!start.unsure)
            way([{ use, omen: WHITTLE, n, run: chaos(pool, "lowest") }]);
          for (const side of ["p", "s"] as const)
            way([{ use, omen: OMEN[side].chaos, n, run: chaos(pool, side) }]);
        }
      }
    }
    for (const { name, piece } of tools.swaps) {
      if (worth([...start.mods, piece]) - now < 0.5) continue;
      for (const side of [undefined, "p", "s"] as const) {
        way([
          {
            use: name,
            omen: side && OMEN[side].swap,
            n: 1,
            run: swap(piece, side),
          },
        ]);
      }
    }
    if (tools.marks && start.mods.length >= 4) {
      GRADES.forEach((g, i) => {
        if (i === 0 && start.itemLevel > PLAIN_TO) return;
        for (const n of [1, 2]) {
          way([
            {
              use: tools.marks![i],
              // one reforge, with a mark for each mod
              n: 1,
              run: forge(tools.pool(FLOOR.big[g]), n),
            },
          ]);
          const made = out.at(-1);
          if (n > 1 && made?.steps[0].use === tools.marks![i]) {
            made.steps[0].upTo = n;
            made.moves[0].price *= n;
            made.most *= n;
          }
        }
      });
    }
    return out;
  }

  // ---- up to a rare first
  const has = start.mods.length;
  for (const small of GRADES) {
    const pool = tools.pool(FLOOR.small[small]);
    const first: Part[] = [
      {
        use: called(small, "Orb of Transmutation"),
        n: start.rarity === "normal" ? 1 : 0,
        must: true,
        run: add(pool, 1),
      },
      {
        use: called(small, "Orb of Augmentation"),
        n: has >= 2 ? 0 : 1,
        must: true,
        run: add(pool, 1),
      },
    ];
    // the dear small orbs make no difference with nothing left to add
    if (small && has >= 2) break;
    const good = sides(start.mods);
    const finish = (g: Grade): Part[][] => [
      [],
      ...[1, 2, 3].map((n) => [exalt(g, n)]),
      ...good.flatMap((side) => [1, 2].map((n) => [exalt(g, n, side)])),
      ...bones(good).map((b) => [b]),
      ...bones([])
        .filter((b) => !b.omen)
        .slice(-2)
        .flatMap((b) => [1, 2].map((n) => [b, exalt(g, n)])),
    ];
    for (const g of GRADES) {
      const regal: Part = {
        use: called(g, "Regal Orb"),
        n: 1,
        must: true,
        run: add(tools.pool(FLOOR.big[g]), 3),
      };
      for (const then of finish(g)) {
        way([...first, regal, ...then]);
        for (const { name, piece } of tools.essences) {
          if (worth([...start.mods, piece]) - now < 0.5) continue;
          if (
            start.mods.some(
              (m) => m.side === piece.side && m.group === piece.group,
            )
          )
            continue;
          way([
            ...first,
            {
              use: name,
              n: 1,
              must: true,
              run: (s) => {
                if (s.mods.some((m) => m.group === piece.group)) return false;
                s.mods.push({ ...piece, crafted: true });
                return true;
              },
            },
            ...then,
          ]);
        }
      }
    }
  }
  return out;
}

export interface Outcome {
  /** 0-1, how often it reaches the goal */
  chance: number;
  /** 0-1, how often it ends worse than it started */
  worse: number;
  /** on average, in exalted */
  cost: number;
  most: number;
  /** what `payoff` makes of the ends, on average */
  payoff: number;
  /** the same for the ones that reach the goal */
  landed: number;
}

export function random(seed: number): Dice {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays one way out many times, stopping as soon as it is good enough */
export function play(
  way: Way,
  start: Start,
  worth: Worth,
  goal: number,
  runs: number,
  payoff: (value: number) => number = () => 0,
): Outcome {
  const dice = random(7);
  const before = worth(start.mods);
  let won = 0;
  let lost = 0;
  let spent = 0;
  let paid = 0;
  let landed = 0;
  for (let run = 0; run < runs; run += 1) {
    const s: State = { mods: start.mods.slice(), forged: false };
    let value = before;
    for (const m of way.moves) {
      if (value >= goal && !m.must) break;
      if (!m.run(s, dice, worth)) continue;
      spent += m.price;
      value = worth(s.mods);
    }
    const pays = payoff(value);
    paid += pays;
    if (value >= goal) {
      won += 1;
      landed += pays;
    } else if (value < before - 0.3) lost += 1;
  }
  return {
    chance: won / runs,
    worse: lost / runs,
    cost: spent / runs,
    most: way.most,
    payoff: paid / runs,
    landed: won ? landed / won : 0,
  };
}

/** What the ones that reach the goal have on them, from the plainest to the best */
export function finished(
  way: Way,
  start: Start,
  worth: Worth,
  goal: number,
  runs: number,
): Piece[][] {
  const dice = random(23);
  const out: Array<{ mods: Piece[]; value: number }> = [];
  for (let run = 0; run < runs; run += 1) {
    const s: State = { mods: start.mods.slice(), forged: false };
    let value = worth(s.mods);
    for (const m of way.moves) {
      if (value >= goal && !m.must) break;
      if (m.run(s, dice, worth)) value = worth(s.mods);
    }
    if (value >= goal) out.push({ mods: s.mods.slice(), value });
  }
  return out.sort((a, b) => a.value - b.value).map((x) => x.mods);
}

/** What to do after a step, when it lands and when it misses */
export interface Branch {
  /** 0-1, how often this step gets it to the goal, when you come to it */
  lands: number;
  /** what the step costs when you come to it, on average */
  cost: number;
  /** 0-1, how often a miss still leaves an item to go on with. 0 on the last step */
  goOn: number;
  /** what it has to be worth by then to go on; null when any will do */
  from: number | null;
  /** 0-1, how often going on still gets there */
  later: number;
  /** the item isn't rare yet, so the next step follows whatever lands */
  early?: boolean;
}
export interface Traced {
  branches: Branch[];
  /** how items look that missed every step, a few of them */
  missed: Piece[][];
}

/**
 * Plays the way out again and asks after each step: go on or give up? Going on
 * has to be worth more than it costs from there, with what is on the item then.
 */
export function trace(
  way: Way,
  start: Start,
  worth: Worth,
  goal: number,
  runs: number,
  /** what an item at the goal is worth to you, in exalted */
  prize: number,
): Traced {
  const dice = random(11);
  const n = way.steps.length;
  type Visit = { value: number; won: boolean; after: number; cost: number };
  const seen: Visit[][] = Array.from({ length: n }, () => []);
  const missed: Piece[][] = [];
  for (let run = 0; run < runs; run += 1) {
    const s: State = { mods: start.mods.slice(), forged: false };
    let value = worth(s.mods);
    let spent = 0;
    const mine: Array<{ at: number; value: number; from: number; to: number }> =
      [];
    for (const m of way.moves) {
      if (value >= goal && !m.must) break;
      const from = spent;
      if (m.run(s, dice, worth)) {
        spent += m.price;
        value = worth(s.mods);
      }
      const last = mine.at(-1);
      if (last?.at === m.at) Object.assign(last, { value, to: spent });
      else mine.push({ at: m.at, value, from, to: spent });
    }
    const won = value >= goal;
    for (const v of mine)
      seen[v.at].push({
        value: v.value,
        won,
        after: spent - v.to,
        cost: v.to - v.from,
      });
    if (!won && missed.length < 8) missed.push(s.mods);
  }
  return {
    missed,
    branches: seen.map((visits, i) => {
      const all = visits.length || 1;
      const misses = visits
        .filter((v) => v.value < goal)
        .sort((a, b) => b.value - a.value);
      const out: Branch = {
        lands: 1 - misses.length / all,
        cost: visits.reduce((a, v) => a + v.cost, 0) / all,
        goOn: 0,
        from: null,
        later: 0,
      };
      if (way.moves.some((m) => m.at > i && m.must)) out.early = true;
      if (!visits.length) out.lands = 0;
      if (i === n - 1 || !misses.length) return out;
      // the best place to draw the line between going on and giving up
      let sum = 0;
      let wins = 0;
      let best = 0;
      misses.forEach((v, k) => {
        sum += (v.won ? prize : 0) - v.after;
        wins += v.won ? 1 : 0;
        // equal ones go the same way
        if (misses[k + 1] && misses[k + 1].value > v.value - 1e-6) return;
        // a handful of runs proves nothing
        if (k + 1 < Math.min(30, misses.length) || sum <= best) return;
        best = sum;
        out.goOn = (k + 1) / misses.length;
        out.from = k + 1 < misses.length ? v.value : null;
        out.later = wins / (k + 1);
      });
      if (out.goOn > 0.97) out.from = null;
      return out;
    }),
  };
}
