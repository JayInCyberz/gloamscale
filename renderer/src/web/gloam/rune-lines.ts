// The lines of a rune, soul core or idol, each with its own numbers.
import type { AugmentLineData } from "@/assets/data";

export interface RuneLine {
  /** "#% to Cold Resistance" */
  ref: string;
  values: number[];
  /** "+22% to Cold Resistance", now and then over two lines */
  text: string;
}
/** What it gives on one kind of piece */
export const runeLines = (
  augment: AugmentLineData[] | undefined,
  category: string,
) =>
  linesOf(
    (augment ?? []).filter((l) =>
      (l.categories as string[]).includes(category),
    ),
  );
/** Lines that go together, on one kind of piece */
export function linesOf(lines: AugmentLineData[]): RuneLine[] {
  // each line holds the numbers of all of them: its own come in their turn, and
  // one without a number has a place among them too
  let next = 0;
  return lines.map((l) => {
    const places = l.string.split("#").length - 1;
    const values = Array.from(
      { length: places },
      (_, i) => l.values[Math.min(next + i, l.values.length - 1)],
    );
    next += Math.max(1, places);
    const plus = /^#%? to (?!#)| by # of your /.test(l.string);
    let i = 0;
    const text = l.string.replace(/#/g, () => {
      const n = values[i++];
      return (plus && n > 0 ? "+" : "") + String(n);
    });
    return { ref: l.string, values, text: asGame(text) };
  });
}
/** "-20% more Attack Damage" is "20% less Attack Damage" in the game */
const asGame = (line: string) =>
  line
    .replace(/-([\d.]+%) increased/g, "$1 reduced")
    .replace(/-([\d.]+%) more/g, "$1 less")
    .replace(/-([\d.]+%) faster/g, "$1 slower");
