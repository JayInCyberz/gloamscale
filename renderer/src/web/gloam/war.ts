// The war for the castles in numbers: how strong the next enemy is, what a commander
// needs for your waystones, what a battle costs in Supplies and what the Warlords
// bring. The rules were counted by players on 1.0.1 and are kept together by PoExile
// and Exilesbase; nothing of it stands in the game, so the page says "about".
import type { Source } from "./farms";

export const WAR_SOURCES: Source[] = [
  {
    name: "PoExile, war plan",
    url: "https://poexile.com/factions/guide/war-plan/",
    date: "2027-01-01",
  },
  {
    name: "PoExile, commanders",
    url: "https://poexile.com/factions/guide/commanders/",
    date: "2027-01-01",
  },
  {
    name: "Exilesbase, armies and castles",
    url: "https://exilesbase.com/blog/poe2-conquerors-army-and-castles",
    date: "2026-12-30",
  },
  {
    name: "All Things How, Warlords",
    url: "https://allthings.how/path-of-exile-2-conquerors-of-wraeclast-farm/",
    date: "2026-12-29",
  },
];

// ---- battles
/** how many of your armies the game looks back on */
export const LOOKS_BACK = 5;
/** below this average enemies get no weaker */
const FLOOR = 3600;

export interface Battle {
  name: string;
  enemy: number;
  /** without this the battle can't start */
  least: number;
  /** with this hardly anyone dies */
  safe: number;
}
/** The next enemies, from the Power of your last armies, the newest last */
export function nextBattles(armies: number[]): Battle[] {
  const last = armies.slice(-LOOKS_BACK);
  if (!last.length) return [];
  const mean = last.reduce((a, b) => a + b, 0) / last.length;
  const base = Math.max(FLOOR, mean);
  return (
    [
      ["Crossed swords", 1 / 2],
      ["Crossed swords in flames", 3 / 4],
    ] as const
  ).map(([name, share]) => {
    const enemy = base * share;
    return {
      name,
      enemy: Math.round(enemy),
      least: Math.round((enemy * 2) / 3),
      safe: Math.round(enemy * 2.5),
    };
  });
}
/** how many wins with the least army until enemies are as weak as they get */
export function winsToFloor(armies: number[]): number {
  let last = armies.slice(-LOOKS_BACK);
  for (let n = 0; n < 99; n++) {
    const [plain] = nextBattles(last);
    if (!plain || plain.enemy <= (FLOOR / 2) * 1.05) return n;
    last = [...last, plain.least].slice(-LOOKS_BACK);
  }
  return 99;
}

/** Supplies a battle costs, by the tier of the waystone you open it with */
export const SUPPLIES: Array<[tier: number, cost: number]> = [
  [1, 750],
  [5, 946],
  [10, 1639],
  [13, 2552],
  [14, 2994],
  [15, 3529],
  [16, 4174],
];

// ---- commanders
/** Gold for one Power at your stronghold */
const GOLD = 10;
/** Power a commander needs, and about loses, for one map */
export const mapPower = (tier: number, drop: number, mods: number) =>
  Math.round((701 + 37 * (tier - 1)) * (1 + drop / 100 + mods / 10));
export function trip(s: {
  tier: number;
  /** the waystone's own drop chance line */
  drop: number;
  /** mods of the tablet, its built-in one too */
  mods: number;
  maps: number;
}) {
  const each = mapPower(s.tier, s.drop, s.mods);
  return {
    each,
    power: each * s.maps,
    gold: each * s.maps * GOLD,
    // ten near maps took one player about six hours
    hours: Math.round(s.maps * 0.6 * 10) / 10,
  };
}

// ---- what the Warlords bring
export interface Warlord {
  name: string;
  castle: string;
  signet: string;
  vial: string;
}
export const WARLORDS: Warlord[] = [
  {
    name: "Eldra",
    castle: "Rathmire Castle",
    signet: "Sevira's First Signet",
    vial: "Bloodvial of Eldra",
  },
  {
    name: "Rithva",
    castle: "Lazarin Castle",
    signet: "Sevira's Second Signet",
    vial: "Bloodvial of Rithva",
  },
  {
    name: "Laukoto",
    castle: "Morukoa Castle",
    signet: "Sevira's Third Signet",
    vial: "Bloodvial of Komaki",
  },
];
/** the dearest first; one without prices goes last */
export const warlordPays = (
  priceOf: (name: string) => number | null | undefined,
) =>
  WARLORDS.map((w) => {
    const signet = priceOf(w.signet) ?? null;
    const vial = priceOf(w.vial) ?? null;
    return { ...w, ex: signet == null ? null : signet + (vial ?? 0) };
  }).sort((a, b) => (b.ex ?? -1) - (a.ex ?? -1));

// ---- your stronghold
export interface Faction {
  id: string;
  name: string;
  /** the shortest way to troops worth their gold */
  first: string;
  supplies: number;
  gets: string;
  last: string;
}
export const FACTIONS: Faction[] = [
  {
    id: "ezomyte",
    name: "Ezomyte",
    first: "Barracks II, then III",
    supplies: 16000,
    gets: "Ezomyte Champions: 8 Power each instead of 4, and 75% less damage from ranged troops.",
    last: "The Cathedral (41,503) for Seraphs, once the rest pays for itself.",
  },
  {
    id: "maraketh",
    name: "Maraketh",
    first: "Spearfighter Garrison I, then Red Guard Barracks I",
    supplies: 4400,
    gets: "Faridun Heavy Infantry: 7 Power each instead of 5, and 75% less damage from ranged troops.",
    last: "The five levels of the Trading Post (97,600).",
  },
  {
    id: "karui",
    name: "Karui",
    first: "Jade Quarry I, then Naval Outpost I and II",
    supplies: 10800,
    gets: "Honoured Warmasters: 13 Power each instead of 7.",
    last: "The Forest of Tawhoa and both Volcanoes (63,200).",
  },
];
export const WAR_TIPS: string[] = [
  "Open a battle you are unsure of with a tier 1 waystone: 750 Supplies instead of 3,529, and weaker enemies. Warlords can only be beckoned from tier 15 up.",
  "The beacon that brings a Warlord back comes after about half of the plain battles and more often after one in flames. Since 1.0.1 many players miss it or can't press it.",
  "Every stack in your eight slots counts as part of your army, placed or not. Take out what you don't need before a battle meant to make enemies weaker.",
  "Veterans and Elites cost the same gold as the others at an outpost, so take those first. An outpost never refills; your stronghold does, up to a cap, at less than half the gold.",
  "Melee troops in front, ranged ones behind. The siege weapon goes on the third square from the left in the back row.",
  "Another player's castle takes 1.5 to 2 times its Power, often hundreds of thousands, and your next five enemies are as strong as that army makes them.",
];
