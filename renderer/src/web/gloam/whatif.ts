// A copy of your character with several pieces swapped at once. Adding up what
// each brings alone would be wrong: resistances cap, and damage multiplies.
// The same estimates as in gains.ts, worked out for the whole of your gear.
import { Element, ELEMENTS, RES_CAP, ScoredMod, WornItem } from "./config";
import { ATTRS, givesOf } from "./build";
import { critNow, PER_LEVEL, restFactor, stepsOf, wornDamage } from "./damage";
import { spellPower } from "./spell-damage";
import {
  bulkSwap,
  esIn,
  flatIn,
  levelKey,
  lifeIn,
  Me,
  resChange,
  sum,
  survivalOf,
  yourMods,
} from "./gains";

export type Swaps = Record<string, WornItem | null>;

export function swapped(worn: WornItem[], swaps: Swaps): WornItem[] {
  const kept = worn.filter((w) => !(w.slot in swaps));
  return [
    ...kept,
    ...Object.entries(swaps).flatMap(([slot, w]) =>
      w ? [{ ...w, slot }] : [],
    ),
  ];
}

const all = (worn: WornItem[], f: (mods: ScoredMod[]) => number) =>
  worn.reduce((a, w) => a + f(w.mods), 0);
const key = (k: string) => (mods: ScoredMod[]) => sum(mods, k);

export type WeaponSet = "I" | "II";
/** Weapon hits a second with all of this on. Only good to compare with itself. */
export function power(
  me: Me,
  after: WornItem[],
  set: WeaponSet = "I",
): number | null {
  if (me.style?.known && me.style.way === "minion") return null;
  if (me.style?.known && me.style.way === "spell") {
    const other = set === "I" ? "Set II " : "Set I ";
    return spellPower(
      after.filter((w) => !w.slot.startsWith(other)),
      me.style,
      me.stats,
    );
  }
  const held = after.flatMap((w) => {
    const d = w.slot.startsWith(`Set ${set} `) ? wornDamage(w) : null;
    return d?.aps
      ? [{ d, dagger: /Dagger/i.test(w.category ?? "Dagger") }]
      : [];
  });
  if (!held.length) return null;
  const isAround = (w: WornItem) => !/^Set /.test(w.slot) && !w.damage;
  const now = me.worn.filter(isAround);
  const then = after.filter(isAround);
  // what your tree and gems do for crits stays, the gear's part changes
  const crit = critNow(me.stats, me.worn);
  const more = (k: string) => (all(then, key(k)) - all(now, key(k))) / 100;
  const from = {
    ...crit,
    scale: Math.max(0, crit.scale + more("critChance")),
    boost: Math.max(0, crit.boost + more("critDamage")),
  };
  const flat = all(then, flatIn);
  const level = held[0].dagger ? PER_LEVEL.dagger : PER_LEVEL.other;
  const levels =
    held.reduce((a, h) => a + (h.d.levels ?? 0), 0) +
    all(then, key(levelKey(me.style)));
  const hits = held.reduce((a, { d }) => {
    const s = stepsOf(d, from);
    return a + (s.hit + flat) * s.crits;
  }, 0);
  const rest = restFactor(
    held.map((h) => h.d),
    yourMods(
      me,
      then.flatMap((w) => w.mods),
    ),
    me.level,
  );
  // two weapons take turns
  const time = held.reduce((a, { d }) => a + 1 / d.aps, 0);
  return (
    (hits / time) *
    rest *
    (1 + all(then, key("attackSpeed")) / 100) *
    (1 + level) ** levels
  );
}

export interface Line {
  label: string;
  from: number;
  to: number;
  unit: string;
}
export interface WhatIf {
  /** 0.1 = 10% more; null when it can't be worked out */
  damage: number | null;
  /** worked out for your whole build */
  whole: boolean;
  /** with the other weapon set, when that changes or differs */
  damage2: number | null;
  survival: number | null;
  res: Array<{
    el: Element;
    from: number | null;
    to: number | null;
    /** points over the cap, which do nothing */
    over: number;
  }>;
  lines: Line[];
  warnings: string[];
}

/** marks the warnings that go by sums; the engine's word is better */
export const DROPS = "drops to";
const OTHER: Array<[string, string, string]> = [
  ["moveSpeed", "Movement speed", "%"],
  ["spirit", "Spirit", ""],
  ["mana", "Mana from gear", ""],
  ["rarity", "Item rarity", "%"],
];

/** `rerune`: the runes you have go into the new pieces too */
export function whatIf(me: Me, swaps: Swaps, rerune: boolean): WhatIf {
  const after = swapped(me.worn, swaps);
  const gone = me.worn.filter((w) => w.slot in swaps);
  const come = after.filter((w) => w.slot in swaps);
  const change = (f: (mods: ScoredMod[]) => number) =>
    all(come, f) - all(gone, f);
  const runes = (list: WornItem[], el: Element) =>
    list.reduce((a, w) => a + (w.runes?.[el] ?? 0), 0);

  const dMods = resChange(
    me,
    gone.map((w) => w.slot),
    come,
  );
  const dRes = Object.fromEntries(
    ELEMENTS.map((el) => [
      el,
      dMods[el] + (rerune ? 0 : runes(come, el) - runes(gone, el)),
    ]),
  ) as Record<Element, number>;
  const life = change(lifeIn);
  const bulk = bulkSwap(me, gone, come);
  const es = bulk ? bulk.to.shield - bulk.from.shield : change(esIn);

  const ratio = (set: WeaponSet) => {
    const was = power(me, me.worn, set);
    const is = power(me, after, set);
    return was && is ? is / was - 1 : null;
  };
  // a piece saved by an older version has no text to give the engine
  const pieces = Object.entries(swaps).map(([slot, w]) => ({
    slot,
    text: w ? (w.text ?? "") : null,
    runes: rerune,
  }));
  const full = (set: 1 | 2) =>
    pieces.some((p) => p.text === "") ? undefined : me.full?.(pieces, set);
  const whole = full(1);
  const damage = whole ?? ratio("I");
  const damage2 = full(2) ?? ratio("II");

  const s = me.stats ?? {};
  const lines: Line[] = [];
  const line = (label: string, from: number, by: number, unit = "") => {
    if (Math.abs(by) >= 0.5) lines.push({ label, from, to: from + by, unit });
  };
  if (s.Life) line("Life", s.Life, life);
  else line("Life from gear", all(me.worn, lifeIn), life);
  if (s.EnergyShield) line("Energy shield", s.EnergyShield, es);
  for (const [k, label] of [
    ["armour", "Armour"],
    ["evasion", "Evasion"],
  ] as const)
    if (bulk && s[label]) line(label, bulk.from[k], bulk.to[k] - bulk.from[k]);
  const warnings: string[] = [];
  for (const [k, stat, name] of ATTRS) {
    const by = change((m) => givesOf(m, k));
    if (s[stat] == null)
      line(
        `${name} from gear`,
        all(me.worn, (m) => givesOf(m, k)),
        by,
      );
    else {
      line(name, s[stat], by);
      const need = s[`Req${stat}`];
      if (need != null && s[stat] >= need && s[stat] + by < need) {
        warnings.push(
          `${name} ${DROPS} ${Math.round(s[stat] + by)}, and something you use needs ${Math.round(need)}.`,
        );
      }
    }
  }
  for (const [k, label, unit] of OTHER) {
    line(label, all(me.worn, key(k)), change(key(k)), unit);
  }

  const res = ELEMENTS.map((el) => {
    const from = me.res[el] ?? null;
    const to = from == null ? null : from + dRes[el];
    return { el, from, to, over: to == null ? 0 : Math.max(0, to - RES_CAP) };
  });
  for (const r of res) {
    if (
      r.from != null &&
      !(r.el === "chaos" && me.style?.ci) &&
      r.to! < r.from &&
      r.to! < (r.el === "chaos" ? 0 : RES_CAP) - 0.5 &&
      r.from - r.to! >= 5
    ) {
      warnings.push(
        `${r.el[0].toUpperCase()}${r.el.slice(1)} resistance falls from ${Math.round(r.from)}% to ${Math.round(r.to!)}%.`,
      );
    }
  }
  return {
    damage,
    whole: whole != null,
    damage2,
    survival:
      (pieces.some((p) => p.text === "") ? undefined : me.guard?.(pieces)) ??
      survivalOf(me, { res: dRes, life, es, bulk }),
    res,
    lines,
    warnings,
  };
}

/** In words, to go by without reading the table */
export function inShort(w: WhatIf): string {
  const d = w.damage ?? 0;
  const s = w.survival ?? 0;
  if (w.damage == null && w.survival == null)
    return "Not enough is known to compare.";
  const up = (x: number) => x > 0.01;
  const down = (x: number) => x < -0.01;
  const d2 = w.damage2 ?? 0;
  // the two weapon sets pull apart, so one word would hide half of it
  if ((up(d2) && !up(d)) || (down(d2) && !down(d))) {
    const say = (x: number) =>
      up(x) ? "hits harder" : down(x) ? "hits softer" : "stays as it is";
    const live = up(s)
      ? " You survive longer."
      : down(s)
        ? " You die sooner."
        : "";
    return `Weapon set II ${say(d2)}, set I ${say(d)}.${live}`;
  }
  if (up(d) && up(s)) return "Better on both sides.";
  if (down(d) && down(s)) return "Worse on both sides.";
  if (up(d) && down(s)) return "Hits harder, dies sooner.";
  if (down(d) && up(s)) return "Survives longer, hits softer.";
  if (up(d) || up(s)) return up(d) ? "Hits harder." : "Survives longer.";
  if (down(d) || down(s)) return down(d) ? "Hits softer." : "Dies sooner.";
  return "About the same.";
}
