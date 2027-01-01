// How hard one weapon hits next to another. An estimate: it knows the weapon and,
// after a character import, your crit. It does not know what your tree and gems
// do for physical, cold or lightning damage on their own.
//
// The rules follow Path of Building (PoE2), src/Classes/Item.lua and
// src/Modules/CalcOffence.lua, read on 2026-12-30:
// - quality multiplies physical damage, on top of "% increased Physical Damage"
// - attack speed is rounded to two decimals
// - a crit does 100% more; the weapon's "+% to Critical Damage Bonus" is added to
//   that first, and "increased Critical Damage Bonus" elsewhere multiplies the sum
// - with two weapons each does half the hits, and the time a hit takes is the
//   average of both
import { ItemCategory, ParsedItem } from "@/parser";
import type { WornItem } from "./config";
import { WEAPONS } from "./weapon-bases";
import {
  type Adds,
  HIT_RUNES,
  IRON_PCT,
  pickRune,
  type RuneShop,
} from "./runes";

export interface WeaponDamage {
  /** averages per hit, physical at 20% quality when it can still get there */
  phys: number;
  ele: number;
  /** missing on weapons saved before version 1.24 */
  chaos?: number;
  /** attacks a second */
  aps: number;
  /** crit chance in % */
  crit: number;
  /** crit damage bonus the weapon itself adds, in % */
  bonus: number;
  /** levels it adds to attack skills, missing on weapons saved before 1.24 */
  levels?: number;
}

/** They cast, so their few attack numbers say nothing */
const CASTERS = new Set<ItemCategory | undefined>([
  ItemCategory.Wand,
  ItemCategory.Staff,
  ItemCategory.Sceptre,
]);

/**
 * What one skill level adds to an attack's damage. In Path of Building's data the
 * dagger attacks grow 4 to 5% a level, the middle of all attacks 6.5%.
 */
export const PER_LEVEL = { dagger: 0.05, other: 0.065 };

const FLAT_PHYS = /^Adds # to # Physical Damage$/i;
const FLAT_ELE = /^Adds # to # (?:Fire|Cold|Lightning) Damage$/i;

const LEVELS = /^\+?# to Level of all (?:(?:Melee|Projectile|Attack) )?Skills$/;
const mid = (m: RegExpExecArray | null) =>
  m ? (Number(m[1]) + Number(m[2])) / 2 : 0;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** null for anything that isn't a weapon to attack with */
export function damageOf(item: ParsedItem): WeaponDamage | null {
  if (CASTERS.has(item.category) || item.isUnidentified) return null;
  const sum = (ref: RegExp) =>
    item.newMods
      .flatMap((m) => m.stats)
      .filter((s) => ref.test(s.stat.ref))
      .reduce((a, s) => a + (s.roll?.value ?? 0), 0);
  const bonus = sum(/^\+?#% to Critical Damage Bonus$/);
  const levels = sum(LEVELS);
  const now = item.quality ?? 0;
  const later = item.isCorrupted ? now : Math.max(20, now);

  // the game's own numbers, runes and mods included
  if (item.weaponAS && item.weaponCRIT != null) {
    return {
      phys: ((item.weaponPHYSICAL ?? 0) / (1 + now / 100)) * (1 + later / 100),
      ele: item.weaponELEMENTAL ?? 0,
      // the parser passes over this line
      chaos: mid(/^Chaos Damage: (\d+)-(\d+)/m.exec(item.rawText)),
      aps: item.weaponAS,
      crit: item.weaponCRIT,
      bonus,
      levels,
    };
  }
  // an item from Path of Building, or a unique: work them out
  const base = WEAPONS[item.info.refName];
  if (!base) return null;
  const [phys, ele, crit, aps, chaos = 0] = base;
  return {
    phys:
      (phys + sum(FLAT_PHYS)) *
      (1 + sum(/^#% increased Physical Damage$/) / 100) *
      (1 + later / 100),
    ele: ele + sum(FLAT_ELE),
    chaos: chaos + sum(/^Adds # to # Chaos Damage$/i),
    aps: round2(aps * (1 + sum(/^#% increased Attack Speed$/) / 100)),
    crit: round2(
      (crit + sum(/^\+?#% to Critical Hit Chance$/)) *
        (1 + sum(/^#% increased Critical Hit Chance$/) / 100),
    ),
    bonus,
    levels,
  };
}

/** What you wear, with the skill levels older versions did not save */
export const wornDamage = (w: WornItem): WeaponDamage | null =>
  w.damage
    ? {
        ...w.damage,
        levels:
          w.damage.levels ??
          w.mods.reduce(
            (a, m) => (m.key === "meleeLevel" ? a + m.value : a),
            0,
          ),
      }
    : null;

/** What the rest of your character does to crits */
export interface CritFrom {
  /** your crit chance is the weapon's times this */
  scale: number;
  /** your crit damage bonus is 100% and the weapon's own, times this */
  boost: number;
  known: boolean;
}

/** `stats` as Path of Building gives them, with the weapons of the set in use */
export function critFrom(
  stats: Record<string, number> | undefined,
  using: WeaponDamage[],
): CritFrom {
  const plain = { scale: 1, boost: 1, known: false };
  const chance = stats?.CritChance;
  const multi = stats?.CritMultiplier;
  if (!using.length || !chance || !multi || multi < 1) return plain;
  const mean = (f: (w: WeaponDamage) => number) =>
    using.reduce((a, w) => a + f(w), 0) / using.length;
  const crit = mean((w) => w.crit);
  if (!crit) return plain;
  return {
    scale: Math.max(1, chance / crit),
    boost: Math.max(1, ((multi - 1) * 100) / (100 + mean((w) => w.bonus))),
    known: true,
  };
}

/** Every step from the numbers on the weapon to its damage a second */
export interface DamageSteps {
  /** one hit that is no crit */
  hit: number;
  aps: number;
  /** yours with this weapon, in % */
  chance: number;
  bonus: number;
  /** what crits make of the average hit, 1.5 = half more */
  crits: number;
  /** the average hit, crits included */
  average: number;
  perSecond: number;
}

export function stepsOf(w: WeaponDamage, c: CritFrom): DamageSteps {
  const hit = w.phys + w.ele + (w.chaos ?? 0);
  const chance = Math.min(100, w.crit * c.scale);
  const bonus = (100 + w.bonus) * c.boost;
  const crits = 1 + (chance / 100) * (bonus / 100);
  const average = hit * crits;
  return {
    hit,
    aps: w.aps,
    chance,
    bonus,
    crits,
    average,
    perSecond: average * w.aps,
  };
}

/** Average weapon damage a second, crits included */
export const perSecond = (w: WeaponDamage, c: CritFrom) =>
  stepsOf(w, c).perSecond;

/** Two weapons take turns: half the hits each, one after the other */
export function perSecondOfTwo(
  a: WeaponDamage,
  b: WeaponDamage,
  c: CritFrom,
): number {
  return (
    (stepsOf(a, c).average + stepsOf(b, c).average) / (1 / a.aps + 1 / b.aps)
  );
}

export interface DamageRow {
  slot: string;
  worn: WeaponDamage;
  /** what you deal with it next to what you deal now, both hands counted: 0.18 = 18% more */
  more: number;
  /** the weapon against the weapon, as if you held nothing else */
  alone: number;
  /** the weapon in your other hand counts too */
  two: boolean;
  /** where `alone` comes from; the four multiply */
  parts: { hit: number; speed: number; crits: number; levels: number };
}

const setOf = (slot: string) => slot.replace(/ (main|off) hand$/, "");

/** The new weapon in each slot that holds one of its kind */
export function compareWeapons(
  next: WeaponDamage,
  category: string | undefined,
  worn: Array<Pick<WornItem, "slot" | "damage" | "category" | "mods">>,
  c: CritFrom,
): DamageRow[] {
  const level =
    category === ItemCategory.Dagger ? PER_LEVEL.dagger : PER_LEVEL.other;
  const held = worn.flatMap((w) => {
    const damage = wornDamage(w as WornItem);
    return damage?.aps ? [{ slot: w.slot, category: w.category, damage }] : [];
  });
  const a = stepsOf(next, c);
  return held.flatMap(({ slot, category: kind, damage }) => {
    if (kind && category && kind !== category) return [];
    const b = stepsOf(damage, c);
    if (!b.perSecond) return [];
    const parts = {
      hit: a.hit / b.hit - 1,
      speed: a.aps / b.aps - 1,
      crits: a.crits / b.crits - 1,
      levels: (1 + level) ** ((next.levels ?? 0) - (damage.levels ?? 0)) - 1,
    };
    const other = held.find(
      (w) => w.slot !== slot && setOf(w.slot) === setOf(slot),
    )?.damage;
    // levels help the skill, so both hands get them
    const now = other ? perSecondOfTwo(damage, other, c) : b.perSecond;
    const then = other ? perSecondOfTwo(next, other, c) : a.perSecond;
    return [
      {
        slot,
        worn: damage,
        more: (then / now) * (1 + parts.levels) - 1,
        alone: (a.perSecond / b.perSecond) * (1 + parts.levels) - 1,
        two: other != null,
        parts,
      },
    ];
  });
}

/** Your crit, from the weapons of set I */
export const critNow = (
  stats: Record<string, number> | undefined,
  worn: WornItem[],
) =>
  critFrom(
    stats,
    worn.flatMap((w) => {
      const d = w.slot.startsWith("Set I ") ? wornDamage(w) : null;
      return d ? [d] : [];
    }),
  );

/**
 * What each rune you could buy would add to one hit of a weapon, best first.
 * "Increased" physical joins what the weapon has already, so it adds less the
 * more is on it.
 */
export function runesFor(w: WeaponDamage, physPct: number, shop: RuneShop) {
  const iron = IRON_PCT.map((r) => ({
    ...r,
    pct: r.adds,
    adds: (w.phys * r.adds) / 100 / (1 + physPct / 100),
  }));
  return Object.entries({ physical: iron, ...HIT_RUNES })
    .flatMap(([of, sizes]) => {
      const r = pickRune<Adds & { pct?: number }>(sizes, shop);
      return r ? [{ rune: r.name, adds: r.adds, of, pct: r.pct }] : [];
    })
    .sort((a, b) => b.adds - a.adds);
}
