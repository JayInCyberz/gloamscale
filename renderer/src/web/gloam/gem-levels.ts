// What a level adds to a skill gem in the game's own words, from tools/make-levels.py:
// for buffs that don't change your damage it is all there is to go by.
import { shallowRef } from "vue";
import type { GloamConfig } from "./config";
import { skillsOf } from "./full-damage";

/** a line with {} for each number that changes, and those numbers by level */
export type LevelLine = [text: string, ...values: number[][]];

export const levelData = shallowRef<Record<string, LevelLine[]> | null>(null);
let loading: Promise<void> | null = null;
export function loadLevels(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/gem-levels.json`)
    .then(async (r) => {
      levelData.value = (await r.json()) as Record<string, LevelLine[]>;
    })
    .catch((e) => {
      console.warn("No data on gem levels", e);
      loading = null;
    });
  return loading;
}

/** "Gain a Ghost Shroud every 10.2 seconds (now 10.8)" for each line that changes */
export function levelSays(gem: string, from: number, to: number): string[] {
  return (levelData.value?.[gem] ?? []).flatMap(([text, ...values]) => {
    const was = values.map((v) => v[from - 1]);
    const then = values.map((v) => v[to - 1]);
    if (was.includes(undefined!) || then.includes(undefined!)) return [];
    if (was.every((n, i) => n === then[i])) return [];
    let i = 0;
    return [
      `${text.replace(/\{\}/g, () => String(then[i++]))} (now ${was.join(" and ")})`,
    ];
  });
}

/** seconds before Eclipse starts to drain */
const FREE = 3;
/**
 * How long Eclipse lasts when no Darkness comes in: it costs nothing for 3 seconds
 * and then so much a second, as much again more with each one that goes by.
 */
export function eclipseLasts(darkness: number, level: number): number | null {
  const drain = levelData.value?.Eclipse?.find(([t]) => /drains/.test(t))?.[1];
  const a = (drain as number[] | undefined)?.[level - 1];
  return a && darkness > 0
    ? FREE + Math.sqrt(1 + (2 * darkness) / a) - 1
    : null;
}
/** maximum Darkness without anything that adds to it */
const BASE = 30;
export const darknessOf = (cfg: GloamConfig) => skillsOf(cfg)?.darkness ?? BASE;
/** seconds of Eclipse that are worth a gem */
export const LONGER = 0.3;
/** seconds more from a higher level of the gem; null when that isn't known */
export function eclipseGains(cfg: GloamConfig, from: number, to: number) {
  const [was, then] = [from, to].map((n) => eclipseLasts(darknessOf(cfg), n));
  return was && then ? then - was : null;
}
/** What a higher level of a gem does that isn't damage, in sentences; "" when the
 * game gives no number for it */
export function sayLevels(
  cfg: GloamConfig,
  gem: string,
  from: number,
  to: number,
): string {
  const lines = levelSays(gem, from, to);
  if (!lines.length) return "";
  const longer = gem === "Eclipse" ? eclipseGains(cfg, from, to) : null;
  return [
    `At level ${to}: ${lines.join(". ")}.`,
    ...(longer != null
      ? [
          `So it lasts ${longer < 0.05 ? "no" : `about ${longer.toFixed(1)} seconds`} longer with your ${darknessOf(cfg)} maximum Darkness.`,
        ]
      : []),
  ].join(" ");
}
