// Underpriced items: what to look for, which finds deserve a closer look, and
// when one really is cheap. The searches themselves are in use-bargains.ts.
import { ItemCategory } from "@/parser/meta";
import type { PriceInfo, ScoredMod } from "./build";
import { STAT_LABELS } from "./build";
import type { Want, WantedStat } from "./suggest";
import { roleOf, sayKindOf } from "./weapons";

export interface Kind {
  id: string;
  name: string;
  category: ItemCategory;
  /** always asked for */
  must?: Array<[string, number]>;
  any: Array<[string, number]>;
  /** how many of `any` */
  of: number;
}
const RES: Array<[string, number]> = [
  ["coldRes", 30],
  ["lightRes", 30],
  ["fireRes", 30],
  ["chaosRes", 17],
];
/**
 * Mods most builds pay for, at rolls that are good but not rare. A rule of
 * thumb: it only decides where to look, the price comes from the market.
 */
export const KINDS: Kind[] = [
  {
    id: "ring",
    name: "Rings",
    category: ItemCategory.Ring,
    any: [...RES, ["life", 70], ["rarity", 12]],
    of: 3,
  },
  {
    id: "amulet",
    name: "Amulets",
    category: ItemCategory.Amulet,
    any: [...RES, ["life", 80], ["critDamage", 25], ["rarity", 12]],
    of: 3,
  },
  {
    id: "belt",
    name: "Belts",
    category: ItemCategory.Belt,
    any: [...RES, ["life", 90]],
    of: 3,
  },
  {
    id: "boots",
    name: "Boots",
    category: ItemCategory.Boots,
    must: [["moveSpeed", 30]],
    any: [...RES, ["life", 80]],
    of: 2,
  },
  {
    id: "gloves",
    name: "Gloves",
    category: ItemCategory.Gloves,
    any: [...RES, ["life", 80], ["attackSpeed", 10], ["critDamage", 20]],
    of: 3,
  },
  {
    id: "helmet",
    name: "Helmets",
    category: ItemCategory.Helmet,
    any: [...RES, ["life", 80], ["rarity", 12]],
    of: 3,
  },
  {
    id: "chest",
    name: "Body armours",
    category: ItemCategory.BodyArmour,
    any: [...RES, ["life", 100]],
    of: 3,
  },
  {
    id: "dagger",
    name: "Daggers",
    category: ItemCategory.Dagger,
    any: [
      ["physPct", 110],
      ["critDamage", 25],
      ["attackSpeed", 15],
      ["meleeLevel", 3],
    ],
    of: 2,
  },
];

/** What sells on the weapons you know best, at good rolls */
const WEAPON_WISH: Record<string, Kind["any"]> = {
  hit: [
    ["physPct", 110],
    ["critDamage", 25],
    ["attackSpeed", 15],
    ["meleeLevel", 3],
  ],
  cast: [
    ["spellMore", 40],
    ["spellLevel", 2],
    ["castSpeed", 18],
    ["spellCritDamage", 25],
  ],
  lead: [
    ["minionLevel", 2],
    ["spiritPct", 40],
    ["alliesDamage", 60],
  ],
  quiver: [
    ["projLevel", 1],
    ["attackSpeed", 10],
    ["attackCritDamage", 25],
    ["bowDamage", 28],
  ],
};
const RANGED = /^(Bow|Crossbow|TrapTool)$/;
/** The list with your own weapons in it: those you can judge best yourself */
export function kindsFor(weapons: string[]): Kind[] {
  const own = weapons
    .filter((w) => w !== "Dagger" && roleOf(w) !== "guard")
    .map((w): Kind => {
      const role = roleOf(w);
      const any = WEAPON_WISH[role];
      return {
        id: w,
        name: plural(sayKindOf(w)),
        category: w as ItemCategory,
        any: RANGED.test(w)
          ? [...any.slice(0, 3), ["projLevel", 3] as [string, number]]
          : any,
        of: 2,
      };
    });
  const rest = KINDS.filter((k) => k.id !== "dagger");
  const dagger = KINDS.filter((k) => k.id === "dagger");
  return weapons.includes("Dagger") || !own.length
    ? [...rest, ...dagger, ...own]
    : [...rest, ...own];
}
const plural = (w: string) => (w === "Staff" ? "Staves" : `${w}s`);

const LABELS: Record<string, string> = {
  ...STAT_LABELS,
  spellMore: "Spell damage",
  spellLevel: "+Spell levels",
  spellCritDamage: "Spell crit damage",
  spiritPct: "% spirit",
  alliesDamage: "Allies' damage",
  attackCritDamage: "Attack crit damage",
  bowDamage: "Damage with bows",
};
const stat = ([key, min]: [string, number]): WantedStat => ({
  key,
  label: LABELS[key],
  min,
});
export const wantOf = (k: Kind): Want => ({
  slot: "",
  category: k.category,
  must: (k.must ?? []).map(stat),
  any: k.any.map(stat),
  anyMin: k.of,
});

/** "at least 3 of Cold res 30, ..." */
export const sayKind = (k: Kind) => {
  const list = (all: Array<[string, number]>) =>
    all.map(([key, min]) => `${LABELS[key].toLowerCase()} ${min}`);
  return `${k.must ? `${list(k.must).join(", ")}, and ` : ""}at least ${k.of} of ${list(k.any).join(", ")}`;
};

/** What buyers care about on it, against what it asks. Higher deserves a look first. */
export const promise = (mods: ScoredMod[], ex: number) =>
  0.2 * mods.reduce((a, m) => a + m.demand * m.quality, 0) -
  Math.log(Math.max(0.5, ex));

export type Call = "bargain" | "fair" | "dear" | "unsure";
export interface Judged {
  call: Call;
  /** what is left after selling it on at the list price, in exalted */
  profit: number;
  why: string;
}
/** under this much it is not worth the trip */
export const leastProfit = (ask: number) => Math.max(2, ask * 0.25);

/** `info`: the price others ask for the like of it, without this one */
export function judge(ask: number, info: PriceInfo | null): Judged {
  if (!info || info.count < 3) {
    return {
      call: "unsure",
      profit: 0,
      why: "Too few like it to say what it is worth.",
    };
  }
  const profit = info.list - ask;
  const sellers = `${info.count} sellers`;
  if (info.trust === "thin") {
    return {
      call: "unsure",
      profit,
      why: `Nothing close enough to compare among ${sellers}, so this is a guess.`,
    };
  }
  // it has to survive selling it on in a hurry
  if (profit >= leastProfit(ask) && info.quick > ask) {
    return {
      call: "bargain",
      profit,
      why: `Compared with ${sellers} in the past 24 hours.`,
    };
  }
  return {
    call: info.list < ask * 0.85 ? "dear" : "fair",
    profit,
    why: `Compared with ${sellers} in the past 24 hours.`,
  };
}

const ORDER: Record<Call, number> = { bargain: 0, fair: 1, unsure: 2, dear: 3 };
export const byCall = <T extends { judged: Judged }>(a: T, b: T) =>
  ORDER[a.judged.call] - ORDER[b.judged.call] ||
  b.judged.profit - a.judged.profit;
