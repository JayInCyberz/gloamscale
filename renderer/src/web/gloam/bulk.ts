// What the armour, evasion and energy shield written on a piece do for you when
// no build code is there to ask. Chances as Path of Building 2 works them out
// (calcs.monsterHitChance and calcs.armourReduction).
import { CLIENT_STRINGS as _$ } from "@/assets/data";
import type { ScoredMod } from "./config";

export interface Bulk {
  armour: number;
  evasion: number;
  shield: number;
}
type Key = keyof Bulk;
const STAT: Record<Key, string> = {
  armour: "Armour",
  evasion: "Evasion",
  shield: "EnergyShield",
};
const KEYS = Object.keys(STAT) as Key[];
const NONE: Bulk = { armour: 0, evasion: 0, shield: 0 };

/** known once the language is loaded */
const START = (): Record<Key, string> => ({
  armour: _$.ARMOUR,
  evasion: _$.EVASION,
  shield: _$.ENERGY_SHIELD,
});
/** The three numbers at the top of a piece, in the language it was copied in */
export function bulkOf(text: string): Bulk {
  const out = { ...NONE };
  const start = START();
  for (const line of text.split("\n"))
    for (const key of KEYS)
      if (line.startsWith(start[key]))
        out[key] = parseInt(line.slice(start[key].length), 10) || 0;
  return out;
}

const PART: Record<Key, string> = {
  armour: "Armour",
  evasion: "Evasion",
  shield: "Energy Shield",
};
const PERCENT =
  /^(\d+)% increased ((?:(?:Armour|Evasion Rating|Evasion|Energy Shield)(?:, | and )?)+)(?: \(rune\))?$/;
const PLUS = /^\+(\d+) to (?:maximum )?(Armour|Evasion Rating|Energy Shield)/;
/** What the lines of a piece put on its own numbers: points and percent */
function ownLines(text: string, key: Key) {
  let plus = 0;
  let percent = 0;
  for (const line of text.split(/\r?\n/)) {
    const more = PERCENT.exec(line);
    if (more?.[2].includes(PART[key])) percent += Number(more[1]);
    const flat = PLUS.exec(line);
    if (flat?.[2].startsWith(PART[key])) plus += Number(flat[1]);
  }
  return { plus, more: 1 + percent / 100 };
}
/**
 * `next` is the same piece with other mods: its three numbers are still the old
 * ones, and come out as the game would write them.
 */
export function retop(was: string, next: string): string {
  const top = bulkOf(was);
  const quality = 1 + Number(/^Quality: \+(\d+)%/m.exec(was)?.[1] ?? 0) / 100;
  let out = next;
  for (const key of KEYS) {
    if (!top[key]) continue;
    const old = ownLines(was, key);
    const now = ownLines(next, key);
    const base = top[key] / old.more / quality - old.plus;
    const sum = Math.round((base + now.plus) * quality * now.more);
    out = out
      .split("\n")
      .map((l) => (l.startsWith(START()[key]) ? START()[key] + sum : l))
      .join("\n");
  }
  return out;
}

type Base = { ar?: number[]; ev?: number[]; es?: number[] };
/** A text without those numbers, such as a unique's from the list, gets them
 * from its base and its mods. */
export function withTop(text: string, base: Base | undefined): string {
  const start = START();
  const mid = ([a, b]: number[]) => Math.round((a + b) / 2);
  const top = [
    base?.ar && start.armour + mid(base.ar),
    base?.ev && start.evasion + mid(base.ev),
    base?.es && start.shield + mid(base.es),
  ].filter(Boolean);
  if (!top.length || Object.values(bulkOf(text)).some(Boolean)) return text;
  return retop(top.join("\n"), [...top, text].join("\n"));
}

/** "30% increased Evasion Rating" on an amulet works on all you wear */
const RAISES: Record<Key, RegExp> = {
  armour: /^\S+% increased (Global )?Armour(, Evasion)?( and [\w ]+)?$/i,
  evasion:
    /^\S+% increased (Global )?(Armour(, | and ))?Evasion( Rating)?( and Energy Shield)?$/i,
  shield: /^\S+% increased (Global )?(.*and )?(maximum )?Energy Shield$/i,
};
export interface Adds extends Bulk {
  /** percent more of each */
  raises?: Bulk;
}

/** What a piece adds to your sums. A plus to shield on armour is in its number. */
export function bulkIn(
  text: string | undefined,
  mods: ScoredMod[],
  esIn: (mods: ScoredMod[]) => number,
): Adds {
  const bulk = text ? bulkOf(text) : NONE;
  // on armour the percent is in its numbers already
  if (KEYS.some((k) => bulk[k])) return bulk;
  const raises = { ...NONE };
  for (const key of KEYS)
    for (const m of mods) if (RAISES[key].test(m.text)) raises[key] += m.value;
  return { ...NONE, shield: esIn(mods), raises };
}

const within = (x: number, low: number, high: number) =>
  Math.min(high, Math.max(low, x));
/** What a point on gear comes to with your tree, where your sums can't tell */
const USUAL = 2;

/**
 * Your sums before and after a swap. How much a point on your gear comes to is
 * told by your sums on the panel next to what your pieces have.
 */
export function bulkAfter(
  stats: Record<string, number> | undefined,
  worn: Adds[],
  gone: Adds[],
  come: Adds[],
): { from: Bulk; to: Bulk } {
  const from = { ...NONE };
  const to = { ...NONE };
  const add = (list: Bulk[], key: Key) => list.reduce((a, b) => a + b[key], 0);
  const raised = (list: Adds[], key: Key) =>
    list.reduce((a, b) => a + (b.raises?.[key] ?? 0), 0) / 100;
  for (const key of KEYS) {
    const gear = add(worn, key);
    const have = stats?.[STAT[key]];
    const each = have == null ? USUAL : gear ? within(have / gear, 1, 6) : 1;
    from[key] = have ?? gear * each;
    to[key] = Math.max(
      0,
      from[key] +
        each * (add(come, key) - add(gone, key)) +
        gear * (raised(come, key) - raised(gone, key)),
    );
  }
  return { from, to };
}

/** maps don't go higher, and bosses hardly */
const TOP = 84;
/** monsters' accuracy by level, close to the game's own table from 40 on */
const accuracy = (level: number) =>
  391 * Math.exp(0.04 * (Math.min(TOP, level) - 40));
/** and the size of a hit, as the engine takes it */
const hit = (level: number) =>
  690 * Math.exp(0.0325 * (Math.min(TOP, level) - TOP));

/** the share of attacks that miss you */
export const evadeChance = (evasion: number, level: number) =>
  Math.min(0.95, (0.95 * evasion) / (evasion + 4 * accuracy(level)));
/** the share of a physical hit that armour takes off */
export const armourTakes = (armour: number, level: number) =>
  Math.min(0.9, armour / (armour + 10 * hit(level)));
