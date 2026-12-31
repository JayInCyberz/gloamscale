// How your character came along: the numbers of each time it was read in, from
// the character panel or a build code. Kept for each character by itself.
import { statsNow } from "./char-sheet";
import { Element, ELEMENTS, GloamConfig } from "./config";

export interface Reading {
  at: number;
  level: number;
  res: Record<Element, number | null>;
  life?: number;
  es?: number;
}
/** a reading a day for a whole league */
const MOST = 100;
/** readings of one evening belong together */
const SESSION = 12 * 3600e3;

function readingOf(cfg: GloamConfig, at: number): Reading {
  const { Life: life, EnergyShield: es } = statsNow(cfg);
  return {
    at,
    level: cfg.level,
    res: { ...cfg.res },
    ...(life != null && { life }),
    ...(es != null && { es }),
  };
}
const FIELDS = [...ELEMENTS, "level", "life", "es"] as const;
type Field = (typeof FIELDS)[number];
const valueOf = (r: Reading, f: Field): number | null =>
  (f === "level" || f === "life" || f === "es" ? r[f] : r.res[f]) ?? null;
const same = (a: Reading | undefined, b: Reading) =>
  a != null && FIELDS.every((f) => valueOf(a, f) === valueOf(b, f));

/** Before new numbers come in: what was known until now, the first time only */
export function keepStart(cfg: GloamConfig) {
  const at = Math.max(
    cfg.character?.importedAt ?? 0,
    cfg.sheet?.char === cfg.charId ? cfg.sheet.at : 0,
  );
  if (cfg.progress.length || !at) return;
  cfg.progress = [readingOf(cfg, at)];
}
/** After new numbers came in */
export function keepReading(cfg: GloamConfig, now = Date.now()) {
  const next = readingOf(cfg, now);
  const list = cfg.progress;
  if (same(list.at(-1), next)) return;
  // taken back: the reading that went wrong goes, nothing is added
  cfg.progress = same(list.at(-2), next)
    ? list.slice(0, -1)
    : [...list, next].slice(-MOST);
}

const NAMES: Record<Field, string> = {
  cold: "cold",
  chaos: "chaos",
  lightning: "lightning",
  fire: "fire",
  level: "level",
  life: "life",
  es: "energy shield",
};
export interface Step {
  what: string;
  from: number;
  to: number;
  unit: "%" | "";
}
/** What changed since the evening before the newest reading, else since the first */
export function sinceThen(
  list: Reading[],
): { at: number; steps: Step[] } | null {
  const now = list.at(-1);
  if (!now || list.length < 2) return null;
  const then =
    list.findLast((r) => now.at - r.at >= SESSION && !same(r, now)) ?? list[0];
  const steps = FIELDS.flatMap((f): Step[] => {
    const from = valueOf(then, f);
    const to = valueOf(now, f);
    return from == null || to == null || from === to
      ? []
      : [{ what: NAMES[f], from, to, unit: f in now.res ? "%" : "" }];
  });
  return steps.length ? { at: then.at, steps } : null;
}
