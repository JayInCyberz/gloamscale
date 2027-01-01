// What the mods of a coin or a jewel do for your whole build. The engine counts
// them as if they were on you, which gives the same as wearing the piece.
import type { Element, GloamConfig } from "./config";
import { lineAdds, meOf, pickSkill, skillsOf } from "./full-damage";
import { both, type Gain, survivalOf } from "./gains";
import { elementsOf } from "./build";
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

/**
 * The same without your build's code: resistances, life and energy shield are
 * counted off your panel, the rest has no number. null when none of it helps.
 */
export function linesGuess(cfg: GloamConfig, lines: string[]): Gain | null {
  const res: Partial<Record<Element, number>> = {};
  let life = 0;
  let es = 0;
  for (const line of lines.map(settleRolls)) {
    const m = /^\+?([\d.]+)(%?) to (.+)$/.exec(line.trim());
    if (!m) continue;
    const n = Number(m[1]);
    if (m[2]) {
      for (const el of elementsOf(`#% to ${m[3]}`))
        res[el] = (res[el] ?? 0) + n;
    } else if (m[3] === "maximum Life") life += n;
    else if (m[3] === "maximum Energy Shield") es += n;
    // 1 strength is 2 life
    else if (/^(Strength|all Attributes)$/.test(m[3])) life += 2 * n;
  }
  const survival = survivalOf(meOf(cfg), { res, life, es });
  return survival ? { damage: null, survival } : null;
}

/** One name, three rings: the Two-Stone Ring comes with any two of the elements */
const TWO = /(Fire|Cold) and (Cold|Lightning) Resistances$/;
export function builtInBest(cfg: GloamConfig, lines: string[]) {
  const pairs = TWO.test(lines[0] ?? "")
    ? ["Fire and Cold", "Fire and Lightning", "Cold and Lightning"].map((p) => [
        lines[0].replace(TWO, `${p} Resistances`),
      ])
    : [lines];
  const all = pairs.map((l) => ({ lines: l, gain: linesWorth(cfg, l) }));
  // one of them still being tried: nothing that then jumps
  if (all.some((x) => x.gain === undefined)) return { lines, gain: undefined };
  return all.reduce((a, b) =>
    (b.gain ? both(b.gain) : 0) > (a.gain ? both(a.gain) : 0) ? b : a,
  );
}

/** by your whole build, or by your panel as long as there is none */
export const linesWorth = (cfg: GloamConfig, lines: string[]) =>
  cfg.character?.code ? linesGain(cfg, lines) : linesGuess(cfg, lines);
