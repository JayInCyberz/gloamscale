// What the mods of a coin or a jewel do for your whole build. The engine counts
// them as if they were on you, which gives the same as wearing the piece.
import type { GloamConfig } from "./config";
import { lineAdds, pickSkill, skillsOf } from "./full-damage";
import { type Gain } from "./gains";
import { settleRolls } from "./pob";

/** under this a mod does nothing worth a word */
export const SEEN = 0.002;

/** The mods of a copied coin or jewel: what stands under the item level */
export function linesOf(raw: string): string[] {
  const parts = raw.split(/\r?\n-{4,}\r?\n/);
  const at = parts.findIndex((p) => /^Item Level:/m.test(p));
  return (parts[at + 1] ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) => l && !/^[{(]/.test(l) && !/^(Corrupted|Unidentified)$/.test(l),
    )
    .map(settleRolls);
}

/** undefined while it is worked out; a null inside: the numbers can't show it */
export function linesGain(cfg: GloamConfig, lines: string[]): Gain | undefined {
  const skill = pickSkill(skillsOf(cfg)?.skills ?? [], cfg);
  if (!skill || !lines.length) return undefined;
  // a range counts in the middle
  const text = lines.map(settleRolls).join("\n");
  const damage = lineAdds(cfg, skill, text);
  const survival = lineAdds(cfg, skill, text, "linesGuard");
  return damage === undefined || survival === undefined
    ? undefined
    : { damage, survival, whole: true };
}
