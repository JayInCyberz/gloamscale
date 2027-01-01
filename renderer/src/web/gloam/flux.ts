// Fluxes: each turns one random fire, cold or lightning resistance mod of a piece
// into another resistance, of the matching tier. The pairs are the "Mod
// Equivalencies" of poe2db.tw/us/Void_Flux. Look again each patch.
import {
  type Element,
  ELEMENTS,
  type GloamConfig,
  type ScoredMod,
  type WornItem,
} from "./config";
import { survivalOf } from "./gains";

const FLUX: Record<string, Element> = {
  "Blazing Flux": "fire",
  "Chilling Flux": "cold",
  "Crackling Flux": "lightning",
  "Void Flux": "chaos",
};
export const fluxOf = (name: string): Element | null => FLUX[name] ?? null;
export const FLUX_NAMES = Object.keys(FLUX);

/** the top of each elemental tier, and what the chaos mod it turns into rolls */
const TO_CHAOS: Array<[number, number, number]> = [
  [10, 4, 7],
  [15, 8, 11],
  [20, 12, 15],
  [25, 16, 19],
  [30, 16, 19],
  [35, 20, 23],
  [40, 20, 23],
  [45, 24, 27],
];
const PLAIN = /^\+?(\d+)% to (Fire|Cold|Lightning) Resistance$/;
/** What comes out, in the middle of its roll; null when the table doesn't have it */
export function becomes(value: number, to: Element): number | null {
  const tier = TO_CHAOS.find(([top]) => value <= top);
  if (!tier) return null;
  return to === "chaos" ? Math.round((tier[1] + tier[2]) / 2) : value;
}

type Res = Partial<Record<Element, number | null>>;
export interface Turned {
  from: Element;
  lose: number;
  get: number;
  /** your resistances before and after */
  was: [number, number];
  now: [number, number];
  survival: number | null;
}
export interface Flux {
  slot: string;
  /** one for each mod it can land on, all equally likely */
  turns: Turned[];
  /** on average */
  survival: number | null;
  worst: number | null;
}

/** Runes and built-in lines are no mods a Flux can take */
const own = (m: ScoredMod) => !m.implicit;

export function fluxOn(
  w: WornItem,
  cfg: GloamConfig,
  to: Element,
  res: Res = cfg.res,
): Flux | null {
  if (!["Magic", "Rare"].includes(w.rarity ?? "") || w.corrupted) return null;
  const mods = w.mods.filter(own);
  // it can't have the same mod twice, and a mod for two kinds is a case of its own
  if (
    mods.some(
      (m) =>
        m.els.length === 1 &&
        m.els[0] === to &&
        /^\+?\d+% to \w+ Resistance$/.test(m.text),
    ) ||
    mods.some((m) => m.els.length === 2)
  )
    return null;
  const turns = mods.flatMap((m): Turned[] => {
    const hit = PLAIN.exec(m.text);
    const from = m.els[0];
    if (!hit || m.els.length !== 1 || from === to) return [];
    const lose = Number(hit[1]);
    const get = becomes(lose, to);
    const [a, b] = [res[from], res[to]];
    if (get == null || a == null || b == null) return [];
    return [
      {
        from,
        lose,
        get,
        was: [a, b],
        now: [a - lose, b + get],
        survival: survivalOf(
          {
            res: Object.fromEntries(ELEMENTS.map((el) => [el, res[el]])),
            worn: cfg.worn,
            stats: cfg.character?.stats,
          },
          { res: { [from]: -lose, [to]: get } },
        ),
      },
    ];
  });
  if (!turns.length) return null;
  const gains = turns.map((t) => t.survival);
  const known = gains.every((g): g is number => g != null);
  return {
    slot: w.slot,
    turns,
    survival: known
      ? (gains as number[]).reduce((a, g) => a + g, 0) / gains.length
      : null,
    worst: known ? Math.min(...(gains as number[])) : null,
  };
}
