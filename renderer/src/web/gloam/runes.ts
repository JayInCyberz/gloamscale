// What each size of the common runes gives, and which size to buy: the plain
// one is often dearer than the greater one, because fewer of them drop.
// Values from Path of Building's ModRunes.lua, 2026-12-31. No Vue here.
import type { Element } from "./config";

/** adds a rune socket */
export const SOCKET_ORB = "Artificer's Orb";

export type PriceOf = (name: string) => number | null;

export interface RuneKind {
  name: string;
  gives: Partial<Record<Element, number>>;
  level: number;
}
/** in front of the name, and the level it asks for */
export const SIZES = [
  ["Lesser ", 0],
  ["", 15],
  ["Greater ", 30],
  ["Perfect ", 50],
] as const;
const sized = <T>(family: string, values: number[], of: (n: number) => T) =>
  SIZES.map(([size, level], i) => ({
    name: `${size}${family} Rune`,
    level,
    ...of(values[i]),
  }));

/**
 * What goes in armour sockets against damage. All of them may go in uniques
 * and corrupted pieces too.
 */
export const RES_RUNES: RuneKind[] = [
  ...(
    [
      ["Glacial", "cold"],
      ["Storm", "lightning"],
      ["Desert", "fire"],
    ] as const
  ).flatMap(([family, el]) =>
    sized(family, [10, 14, 18, 22], (n) => ({
      gives: { [el]: n } as RuneKind["gives"],
    })),
  ),
  { name: "Soul Core of Tacati", gives: { chaos: 13 }, level: 0 },
  {
    name: "Soul Core of Citaqualotl",
    gives: { cold: 6, lightning: 6, fire: 6 },
    level: 0,
  },
];

export interface Adds {
  name: string;
  level: number;
  adds: number;
}
/** in a weapon you hit with: the middle of the damage one adds to a hit */
export const HIT_RUNES = {
  cold: sized("Glacial", [4, 8, 12, 18], (adds) => ({ adds })),
  lightning: sized("Storm", [5.5, 10.5, 15.5, 20.5], (adds) => ({ adds })),
  fire: sized("Desert", [5, 9, 14.5, 18.5], (adds) => ({ adds })),
};
/** % increased physical damage */
export const IRON_PCT = sized("Iron", [14, 16, 18, 20], (adds) => ({ adds }));
/** in a wand or staff: % of your damage again as that element */
export const CAST_RUNES = {
  Cold: sized("Glacial", [12, 14, 16, 18], (adds) => ({ adds })),
  Lightning: sized("Storm", [12, 14, 16, 18], (adds) => ({ adds })),
  Fire: sized("Desert", [12, 14, 16, 18], (adds) => ({ adds })),
};
/** % increased spell damage */
export const IRON_SPELL = sized("Iron", [25, 40, 50, 60], (adds) => ({ adds }));

/** in armour, shields and weapons alike */
export const ATTR_RUNES = {
  Str: sized("Robust", [6, 9, 12, 15], (adds) => ({ adds })),
  Dex: sized("Adept", [6, 9, 12, 15], (adds) => ({ adds })),
  Int: sized("Resolve", [6, 9, 12, 15], (adds) => ({ adds })),
};

/** a perfect one costs a fortune; without prices nobody should be sent for it */
const DEAR = 50;

/**
 * The one to buy: the strongest that costs next to nothing for you, or else
 * the most for your money within the budget. null when all are too dear.
 * Without any price it is the strongest that is usually cheap.
 */
export function pickRune<T extends Adds>(
  kinds: T[],
  { level, budget, priceOf }: RuneShop,
): (T & { ex: number | null }) | null {
  const can = kinds.filter((k) => k.level <= level && k.adds > 0);
  const priced = can.flatMap((k) => {
    const ex = priceOf?.(k.name);
    return ex == null ? [] : [{ ...k, ex }];
  });
  if (!priced.length) {
    const usual = can
      .filter((k) => k.level < DEAR)
      .sort((a, b) => b.adds - a.adds || a.level - b.level)[0];
    return usual ? { ...usual, ex: null } : null;
  }
  const small = Math.max(1, budget / 10);
  return (
    priced
      .filter((k) => k.ex <= small)
      .sort((a, b) => b.adds - a.adds || a.ex - b.ex)[0] ??
    priced
      .filter((k) => k.ex <= budget)
      .sort((a, b) => b.adds / b.ex - a.adds / a.ex)[0] ??
    null
  );
}
export interface RuneShop {
  level: number;
  /** most to spend on one upgrade, in exalted */
  budget: number;
  priceOf?: PriceOf;
}

/** The rune for one resistance; more than the gap counts for nothing */
export const resRune = (el: Element, gap: number, shop: RuneShop) =>
  pickRune(
    RES_RUNES.filter(
      (r) => r.gives[el] && Object.keys(r.gives).length === 1,
    ).map((r) => ({
      name: r.name,
      level: r.level,
      gives: r.gives[el]!,
      adds: Math.min(gap, r.gives[el]!),
    })),
    shop,
  );
