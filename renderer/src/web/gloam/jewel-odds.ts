// Rolling a jewel yourself: how often it beats the one you would take out, and
// what that costs. A white jewel gets a prefix and a suffix from the two small
// orbs, then one more of each from a Regal and an Exalted Orb. The game doesn't
// say how often each roll comes up, so every one counts as equally likely.
import { both } from "./gains";
import { JEWEL_ROWS } from "./jewel-data";
import type { JewelRow } from "./jewel-gains";
import type { JewelBase } from "./jewel-wish";

/** the lists show each roll at its best, and a fresh one lands in the middle */
export const MIDDLE = 0.83;

export interface JewelOdds {
  /** it takes this many jewels on average */
  tries: number;
  /** what all of those cost in orbs, in exalted */
  cost: number;
  /** after the two small orbs: go on when the two rolls give this much */
  goOn: number;
  /** how often the bigger orbs are called for */
  often: number;
}

/** What each prefix or suffix of a base brings, those that do nothing too */
function poolOf(rows: JewelRow[], base: JewelBase, side: "p" | "s"): number[] {
  const all = JEWEL_ROWS.filter(([s, on]) => s === side && on.includes(base));
  const good = rows
    .filter((r) => r.side === side && r.bases.includes(base))
    .map((r) => both(r.gain) * MIDDLE);
  return [...good, ...Array(all.length - good.length).fill(0)];
}

/** What a perfect one brings: the two best of each side, at a middling roll */
export function bestOf(rows: JewelRow[], base: JewelBase): number {
  const two = (side: "p" | "s") =>
    poolOf(rows, base, side)
      .sort((a, b) => b - a)
      .slice(0, 2)
      .reduce((a, x) => a + x, 0);
  return two("p") + two("s");
}

/** small: a Transmutation and an Augmentation; big: a Regal and an Exalted Orb.
 * null when it (nearly) never gets there */
export function oddsOf(
  rows: JewelRow[],
  base: JewelBase,
  goal: number,
  price: { small: number; big: number },
): JewelOdds | null {
  const p = poolOf(rows, base, "p");
  const s = poolOf(rows, base, "s");
  // for each pair the small orbs can give, how often the big ones finish it
  const pairs = p.flatMap((p1, i) =>
    s.map((s1, j) => {
      let good = 0;
      for (let k = 0; k < p.length; k++)
        for (let l = 0; l < s.length; l++)
          if (k !== i && l !== j && p1 + s1 + p[k] + s[l] >= goal) good++;
      return {
        sum: p1 + s1,
        // good enough already needs no bigger orbs
        chance: p1 + s1 >= goal ? 1 : good / ((p.length - 1) * (s.length - 1)),
      };
    }),
  );
  pairs.sort((a, b) => b.sum - a.sum);
  let best: JewelOdds | null = null;
  let won = 0;
  pairs.forEach((x, i) => {
    won += x.chance;
    // pairs that bring the same are taken or left together
    if (pairs[i + 1]?.sum === x.sum || !won) return;
    const tries = pairs.length / won;
    const often =
      pairs.slice(0, i + 1).filter((y) => y.sum < goal).length / pairs.length;
    const cost = tries * (price.small + often * price.big);
    if (!best || cost < best.cost) best = { tries, cost, goOn: x.sum, often };
  });
  return best;
}

export interface NextOrb {
  orb: "Orb of Augmentation" | "Regal Orb" | "Exalted Orb";
  /** where it can land */
  sides: Array<"p" | "s">;
}
/** What adds the next mod to a jewel you have; null when it is full */
export function nextOrb(
  magic: boolean,
  room: { prefixes: number; suffixes: number },
): NextOrb | null {
  const sides: NextOrb["sides"] = [
    ...(room.prefixes ? (["p"] as const) : []),
    ...(room.suffixes ? (["s"] as const) : []),
  ];
  if (magic)
    return sides.length
      ? { orb: "Orb of Augmentation", sides }
      : { orb: "Regal Orb", sides: ["p", "s"] };
  return sides.length ? { orb: "Exalted Orb", sides } : null;
}

/** What that orb brings on average, every roll as likely as the next */
export function orbBrings(
  rows: JewelRow[],
  base: JewelBase,
  sides: NextOrb["sides"],
  /** the mods it has can't come twice */
  has: string[],
) {
  const all = JEWEL_ROWS.filter(
    ([side, on, , text]) =>
      sides.includes(side) && on.includes(base) && !has.includes(text),
  ).map(([, , , text, top]) => text.replace("#", String(top)));
  const good = rows.filter(
    (r) =>
      sides.includes(r.side) && r.bases.includes(base) && all.includes(r.line),
  );
  return {
    of: all.length,
    /** those worth a word, at a middling roll */
    good: good.filter((r) => both(r.gain) * MIDDLE >= 0.01).length,
    mean: good.reduce((a, r) => a + both(r.gain) * MIDDLE, 0) / all.length,
    best: good.length
      ? good.reduce((a, r) => (both(r.gain) > both(a.gain) ? r : a))
      : null,
  };
}
