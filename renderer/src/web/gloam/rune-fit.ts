// What a rune would do for the character in use, by the priorities it has.
import type { AugmentLineData } from "@/assets/data";
import { fitOf, forYou, RES_KEY, scoreLine } from "./build";
import { ELEMENTS, type Element, type GloamConfig } from "./config";
import { KITS } from "./kit";
import { classNow } from "./profiles";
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
  for (const l of lines) {
    const on = l.categories.find((c) => mayHold.has(c));
    const slots = l.string.split("#").length - 1;
    // with more numbers than places it isn't clear which belongs where
    if (!on || !slots || slots !== l.values.length) continue;
    if (/ per #/.test(l.string) || missing(l.string)) continue;
    let i = 0;
    const text = l.string.replace(/#/g, () => String(l.values[i++]));
    const value = l.values.reduce((a, v) => a + v, 0) / slots;
    if (value <= 0) continue;
    const mod = scoreLine("", WEAPONISH.test(on), l.string, value, {
      line: text,
      shown: text,
      second: false,
    });
    const points = fitOf(forYou([mod], style), weights, base, cfg.useCaps);
    if (points < LEAST || (best && points <= best.points)) continue;
    const where = l.categories.filter((c) => ARMOUR.includes(c)).length;
    best = {
      points,
      text: `${/^[\d.]+%? to /.test(text) ? "+" : ""}${text} on ${
        where === ARMOUR.length ? "armour" : `your ${on.toLowerCase()}`
      }`,
    };
  }
  return best;
}
