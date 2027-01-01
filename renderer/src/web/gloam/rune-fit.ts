// What a rune would do for the character in use, by the priorities it has.
import type { AugmentLineData } from "@/assets/data";
import { fitOf, forYou, RES_KEY, scoreLine } from "./build";
import { ELEMENTS, type Element, type GloamConfig } from "./config";
import { KITS } from "./kit";
import { classNow } from "./profiles";
import { runeLines } from "./rune-lines";
import { type Hit, styleOf } from "./style";
import { goalOf } from "./suggest";

export interface RuneFit {
  points: number;
  /** "+14% to Cold Resistance on armour" */
  text: string;
}

/** Below this it is no reason to pick anything */
const LEAST = 0.5;
const ARMOUR = ["Helmet", "Body Armour", "Gloves", "Boots"];
const WEAPONISH =
  /Bow|Claw|Dagger|Flail|Axe|Mace|Sword|Spear|Talisman|Warstaff|Wand|Staff|Sceptre/;

/** "against Ignited Enemies" only counts for who ignites them */
const NEEDS: Array<[RegExp, Hit]> = [
  [/against (Chilled|Frozen)/, "Cold"],
  [/against Shocked/, "Lightning"],
  [/against Ignited/, "Fire"],
];

/** "-10% to all Maximum Elemental Resistances", "20% less Attack Damage" */
const TAKES = /(^| )-\d|% (less|slower)|reduced|You have no|Cannot/;
/** it reads like a mod you want, and is for something else */
const NOT_YOURS = /Thorns|Equipped Focus|^Base |when on (Full|Low) Life/;

export function runeFit(
  lines: AugmentLineData[] | undefined,
  cfg: GloamConfig,
): RuneFit | null {
  if (!lines?.length) return null;
  const mine = classNow(cfg);
  const mayHold = new Set<string>([
    ...ARMOUR,
    ...(KITS[mine || "Shadow"]?.weapons ?? []),
    ...cfg.worn.flatMap((w) => w.category ?? []),
  ]);
  const style = styleOf(cfg);
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) if (cfg.res[el] != null) base[el] = cfg.res[el]!;
  // the resistance you lack most is worth most, whichever one that is
  const most = Math.max(...ELEMENTS.map((el) => cfg.weights[RES_KEY[el]] ?? 0));
  const weights = { ...cfg.weights };
  for (const el of cfg.useCaps ? ELEMENTS : []) {
    if (base[el] == null) continue;
    const gap = (goalOf(el) - base[el]!) / goalOf(el);
    weights[RES_KEY[el]] = most * Math.max(0, Math.min(1, gap));
  }
  const missing = (line: string) =>
    NEEDS.some(
      ([when, hit]) =>
        when.test(line) &&
        !style.hits.includes(hit) &&
        !(hit === "Cold" && style.eclipse),
    );
  let best: RuneFit | null = null;
  for (const on of new Set(lines.flatMap((l) => l.categories as string[]))) {
    if (!mayHold.has(on)) continue;
    const gives = runeLines(lines, on);
    // one that also takes something away is for you to weigh
    if (gives.some((l) => TAKES.test(l.text))) continue;
    const mods = gives.flatMap((l) => {
      if (!l.values.length || / per #/.test(l.ref)) return [];
      if (NOT_YOURS.test(l.ref) || missing(l.ref)) return [];
      const value = l.values.reduce((a, v) => a + v, 0) / l.values.length;
      return scoreLine("", WEAPONISH.test(on), l.ref, value, {
        line: l.text,
        shown: l.text,
        second: false,
      });
    });
    const points = fitOf(forYou(mods, style), weights, base, cfg.useCaps);
    if (points < LEAST || (best && points <= best.points)) continue;
    const text = gives.map((l) => l.text).join(", ");
    const all = ARMOUR.every(
      (k) =>
        runeLines(lines, k)
          .map((l) => l.text)
          .join(", ") === text,
    );
    best = {
      points,
      text: `${text} on ${all ? "armour" : `your ${on.toLowerCase()}`}`,
    };
  }
  return best;
}
