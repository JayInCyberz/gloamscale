// Quality on your skill gems: what 20% adds to each, and the price of the
// Gemcutter's Prisms it takes.
import type { GloamConfig } from "./config";
import {
  pickSkill,
  qualityAdds,
  skillOf,
  skillsOf,
  vitalsOf,
} from "./full-damage";
import { AT_20 } from "./quality-data";
import { mySkills } from "./style";

export const PRISM = "Gemcutter's Prism";
export const FULL = 20;
const SAVES = /Reservation Efficiency/;
/** what one prism adds, in percent; the game shows it before you use one */
const EACH = 5;

export interface GemQuality {
  name: string;
  /** percent it has now; null when it was never read in */
  has: number | null;
  prisms: number;
  ex: number | null;
  /** what it adds at 20%, in the game's words */
  adds: string[];
  /** to its own damage, and to all your main skill deals; undefined: not yet */
  own?: number | null;
  main?: number | null;
  /** Spirit it frees; undefined: not yet */
  spirit?: number | null;
  /** its group in the damage engine */
  at: { group?: number };
  /** the build you follow has quality on it */
  guide: boolean;
}

/** Skill gems of yours with room for quality, and the prisms that takes */
export function roomIn(cfg: GloamConfig) {
  const rows = new Map<
    string,
    Pick<GemQuality, "name" | "has" | "prisms" | "adds">
  >();
  for (const s of mySkills(cfg)) {
    const has = s.level > 0 ? (s.quality ?? 0) : null;
    if (rows.has(s.name) || !AT_20[s.name] || (has ?? 0) >= FULL) continue;
    const prisms = Math.ceil((FULL - (has ?? 0)) / EACH);
    rows.set(s.name, { name: s.name, has, prisms, adds: AT_20[s.name] });
  }
  return [...rows.values()];
}

/** Your skill gems with room for quality, the most damage first */
export function rankQuality(
  cfg: GloamConfig,
  priceOf: (name: string) => number | null,
): { rows: GemQuality[]; left: number } {
  const each = priceOf(PRISM);
  const all = skillsOf(cfg)?.skills;
  const main = all && pickSkill(all, cfg);
  const wanted = new Set(
    (cfg.guide?.skillSets ?? [])
      .flatMap((s) => s.skills)
      .filter((s) => (s.quality ?? 0) > 0)
      .map((s) => s.name),
  );
  const was = skillsOf(cfg)?.stats.spiritLeft;
  const rows = roomIn(cfg).map((g): GemQuality => {
    const its = main && skillOf(cfg, g.name);
    const swap = its && { group: its.group, on: g.name, quality: FULL };
    const saves = swap && was != null && g.adds.some((t) => SAVES.test(t));
    const then = saves ? vitalsOf(cfg, main, { gem: swap }) : null;
    return {
      ...g,
      ex: each == null ? null : each * g.prisms,
      own: swap ? qualityAdds(cfg, its, swap) : null,
      main: swap ? qualityAdds(cfg, main, swap) : null,
      spirit: then && Math.floor(then.spiritLeft - was! + 1e-6),
      at: { group: its?.group },
      guide: wanted.has(g.name),
    };
  });
  const worth = (r: GemQuality) =>
    (r.main ?? 0) * 10 +
    (r.own ?? 0) +
    (r.spirit ?? 0) / 50 +
    (r.guide ? 0.01 : 0);
  return {
    rows: rows.sort((a, b) => worth(b) - worth(a)),
    left: all
      ? rows.reduce(
          (n, r) =>
            n +
            Number(r.own === undefined) +
            Number(r.spirit === undefined) +
            Number(r.main === undefined),
          0,
        )
      : 0,
  };
}
