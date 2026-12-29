// How hard one dagger hits next to another. An estimate: it knows the weapon and,
// after a character import, your crit. It does not know what your tree and gems
// do for physical, cold or lightning damage on their own.
import { ItemCategory, ParsedItem } from "@/parser";
import { DAGGERS } from "./dagger-bases";

export interface WeaponDamage {
  /** averages per hit, physical at 20% quality when it can still get there */
  phys: number;
  ele: number;
  /** attacks a second */
  aps: number;
  /** crit chance in % */
  crit: number;
  /** crit damage bonus the weapon itself adds, in % */
  bonus: number;
}

const FLAT_PHYS = /^Adds # to # Physical Damage$/i;
const FLAT_ELE = /^Adds # to # (?:Fire|Cold|Lightning) Damage$/i;

/** null for anything but a dagger that can be read */
export function damageOf(item: ParsedItem): WeaponDamage | null {
  if (item.category !== ItemCategory.Dagger || item.isUnidentified) return null;
  const sum = (ref: RegExp) =>
    item.newMods
      .flatMap((m) => m.stats)
      .filter((s) => ref.test(s.stat.ref))
      .reduce((a, s) => a + (s.roll?.value ?? 0), 0);
  const bonus = sum(/^\+?#% to Critical Damage Bonus$/);
  const now = item.quality ?? 0;
  const later = item.isCorrupted ? now : Math.max(20, now);

  // the game's own numbers, runes and mods included
  if (item.weaponAS && item.weaponCRIT != null) {
    return {
      phys: ((item.weaponPHYSICAL ?? 0) / (1 + now / 100)) * (1 + later / 100),
      ele: item.weaponELEMENTAL ?? 0,
      aps: item.weaponAS,
      crit: item.weaponCRIT,
      bonus,
    };
  }
  // an item from Path of Building has no such lines: work them out
  const base = DAGGERS[item.info.refName];
  if (!base) return null;
  const [phys, ele, crit, aps] = base;
  return {
    phys:
      (phys + sum(FLAT_PHYS)) *
      (1 + sum(/^#% increased Physical Damage$/) / 100) *
      (1 + later / 100),
    ele: ele + sum(FLAT_ELE),
    aps: aps * (1 + sum(/^#% increased Attack Speed$/) / 100),
    crit:
      (crit + sum(/^\+?#% to Critical Hit Chance$/)) *
      (1 + sum(/^#% increased Critical Hit Chance$/) / 100),
    bonus,
  };
}

/** What the rest of your character does to crits */
export interface CritFrom {
  scale: number;
  /** crit damage bonus without the weapon's own, in % */
  bonus: number;
  known: boolean;
}

/** `stats` as Path of Building gives them, with the daggers of the set in use */
export function critFrom(
  stats: Record<string, number> | undefined,
  using: WeaponDamage[],
): CritFrom {
  const plain = { scale: 1, bonus: 100, known: false };
  const chance = stats?.CritChance;
  const multi = stats?.CritMultiplier;
  if (!using.length || !chance || !multi || multi < 1) return plain;
  const mean = (f: (w: WeaponDamage) => number) =>
    using.reduce((a, w) => a + f(w), 0) / using.length;
  const crit = mean((w) => w.crit);
  if (!crit) return plain;
  return {
    scale: Math.max(1, chance / crit),
    bonus: Math.max(100, (multi - 1) * 100 - mean((w) => w.bonus)),
    known: true,
  };
}

/** Average weapon damage a second, crits included */
export function perSecond(w: WeaponDamage, c: CritFrom): number {
  const chance = Math.min(100, w.crit * c.scale) / 100;
  return (w.phys + w.ele) * w.aps * (1 + (chance * (c.bonus + w.bonus)) / 100);
}

export interface DamageRow {
  slot: string;
  /** share this dagger adds over the one in the slot, 0.18 = 18% more */
  more: number;
  /** the same for both daggers of the set together, null with one saved */
  pair: number | null;
}

/** The new dagger in each slot that holds one. Two daggers count half each. */
export function compareDaggers(
  next: WeaponDamage,
  worn: Array<{ slot: string; damage?: WeaponDamage | null }>,
  c: CritFrom,
): DamageRow[] {
  const mine = perSecond(next, c);
  return worn.flatMap(({ slot, damage }) => {
    if (!damage) return [];
    const old = perSecond(damage, c);
    if (!old) return [];
    const set = slot.replace(/ (main|off) hand$/, "");
    const other = worn.find(
      (w) => w.slot !== slot && w.slot.startsWith(`${set} `) && w.damage,
    );
    const rest = other ? perSecond(other.damage!, c) : 0;
    return [
      {
        slot,
        more: mine / old - 1,
        pair: other ? (mine + rest) / (old + rest) - 1 : null,
      },
    ];
  });
}
