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
