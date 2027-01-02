// Quality on your skill gems: what 20% adds to each, and the price of the
// Gemcutter's Prisms it takes.
import type { GloamConfig } from "./config";
import { pickSkill, qualityAdds, skillOf, skillsOf } from "./full-damage";
import { AT_20 } from "./quality-data";
import { mySkills } from "./style";

export const PRISM = "Gemcutter's Prism";
export const FULL = 20;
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
  /** its group in the damage engine */
  at: { group?: number };
  /** the build you follow has quality on it */
  guide: boolean;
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
  const rows = new Map<string, GemQuality>();
  for (const s of mySkills(cfg)) {
    const has = s.level > 0 ? (s.quality ?? 0) : null;
    if (rows.has(s.name) || !AT_20[s.name] || (has ?? 0) >= FULL) continue;
    const prisms = Math.ceil((FULL - (has ?? 0)) / EACH);
    const its = main && skillOf(cfg, s.name);
    const swap = its && { group: its.group, on: s.name, quality: FULL };
    rows.set(s.name, {
      name: s.name,
      has,
      prisms,
      ex: each == null ? null : each * prisms,
      adds: AT_20[s.name],
      own: swap ? qualityAdds(cfg, its, swap) : null,
      main: swap ? qualityAdds(cfg, main, swap) : null,
      at: { group: its?.group },
      guide: wanted.has(s.name),
    });
  }
  const list = [...rows.values()];
  const worth = (r: GemQuality) =>
    (r.main ?? 0) * 10 + (r.own ?? 0) + (r.guide ? 0.01 : 0);
  return {
    rows: list.sort((a, b) => worth(b) - worth(a)),
    left: all
      ? list.reduce(
          (n, r) =>
            n + Number(r.own === undefined) + Number(r.main === undefined),
          0,
        )
      : 0,
  };
}
