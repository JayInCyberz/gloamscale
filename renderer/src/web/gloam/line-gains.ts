// What the mods of a coin or a jewel do for your whole build. The engine counts
// them as if they were on you, which gives the same as wearing the piece.
import type { GloamConfig } from "./config";
import { lineAdds, meOf, pickSkill, skillsOf } from "./full-damage";
import { both, type Gain, gainOf } from "./gains";
import { scoreMods } from "./build";
import { parseClipboard } from "@/parser";
import { settleRolls, withHeadings } from "./pob";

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

const EXTRA = /^Gain ([\d.]+)% of Damage as Extra \w+ Damage$/;
/**
 * The same without your build's code: resistances, life and energy shield count
 * off your panel, damage off the weapons you read in, the rest has no number. null when none of it helps.
 */
export function linesGuess(cfg: GloamConfig, lines: string[]): Gain | null {
  if (!lines.length) return null;
  // read like the mods of a piece that fills an empty slot
  const item = parseClipboard(
    withHeadings(
      `Item Class: Rings\nRarity: Rare\nNew Loop\nIron Ring\n--------\nItem Level: 80\n--------\n${lines.map(settleRolls).join("\n")}`,
    ),
  );
  if (item.isErr()) return null;
  const gain = gainOf(meOf(cfg), "", scoreMods(item.value));
  // a share of every hit on top, whatever you hit with
  const extra = lines
    .map(settleRolls)
    .reduce((a, l) => a + Number(EXTRA.exec(l)?.[1] ?? 0), 0);
  if (extra && gain.damage != null)
    gain.damage = (1 + gain.damage) * (1 + extra / 100) - 1;
  return Math.abs(both(gain)) > 1e-6 ? gain : null;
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
