// Best possible roll per item class, from the game's own mod tables (RePoE).
type Row = [
  "p" | "s",
  string,
  Array<[number, string, Array<[number, number]>]>,
];
let ROWS: Record<string, Row[]> = {};
const NUMBER = /(?<![\w.])[+-]?\d+(?:\.\d+)?/g;
const cache = new Map<string, number | null>();

export function setTiers(rows: Record<string, Row[]>) {
  ROWS = rows;
  cache.clear();
}

export async function loadTiers() {
  setTiers(
    await (
      await fetch(`${import.meta.env.BASE_URL}data/gloam/tiers.json`)
    ).json(),
  );
}

/** The best average roll any single mod of this class can give for one stat line ("+45% to Cold Resistance") */
export function topRoll(itemClass: string, line: string): number | null {
  const wanted = line.replace(NUMBER, "#");
  const key = `${itemClass}|${wanted}`;
  if (cache.has(key)) return cache.get(key)!;
  let best: number | null = null;
  const cls = itemClass === "Shields" ? "Tower Shields" : itemClass;
  for (const [, template, tiers] of ROWS[cls] ?? []) {
    let at = 0;
    for (const l of template.split("\n")) {
      const n = (l.match(/#/g) ?? []).length;
      if (l === wanted && n) {
        for (const [, , rolls] of tiers) {
          const r = rolls.slice(at, at + n);
          if (r.length === n) {
            best = Math.max(best ?? 0, r.reduce((a, y) => a + y[1], 0) / n);
          }
        }
      }
      at += n;
    }
  }
  cache.set(key, best);
  return best;
}

export interface TierPlace {
  kind: "p" | "s";
  tier: number;
  of: number;
}

/** Which tier a single stat line falls in, 1 being the best. Null when no one mod gives this line. */
export function placeLine(itemClass: string, line: string): TierPlace | null {
  const wanted = line.replace(NUMBER, "#");
  const nums = (line.match(NUMBER) ?? []).map(Number);
  if (!nums.length) return null;
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  const cls = itemClass === "Shields" ? "Tower Shields" : itemClass;
  for (const [kind, template, tiers] of ROWS[cls] ?? []) {
    if (template !== wanted || !tiers.length) continue;
    const at = tiers.findIndex(
      ([, , rolls]) =>
        avg >= rolls.reduce((a, r) => a + r[0], 0) / rolls.length,
    );
    return { kind, tier: at === -1 ? tiers.length : at + 1, of: tiers.length };
  }
  return null;
}
