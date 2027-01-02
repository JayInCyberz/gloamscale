// What the pages ask the damage engine, and what it says back.

/** Which enemy the damage is counted against */
export type Enemy = "None" | "Boss" | "Pinnacle";

/** A piece in a slot; no text takes off what is there */
export interface EnginePiece {
  slot: string;
  text: string | null;
  /** the runes of the piece it replaces go into it */
  runes?: boolean;
}
export interface EngineBuild {
  /** a Path of Building code, or the XML in it */
  code: string;
  /** put on since the build was read in */
  worn: EnginePiece[];
  enemy: Enemy;
  /** how many of your Shades repeat your attacks; missing: all you can have */
  shades?: number;
  /** what is usually so in a fight, by Path of Building's names for it */
  states?: string[];
  /** your passive points and their weapon set, 0 for both */
  tree?: Array<[number, number]>;
  /** the class that tree is for */
  class?: number;
}
export interface EngineSkill {
  name: string;
  /** the gem it comes from */
  gem?: string;
  group: number;
  active: number;
  /** weapon set */
  set: number;
  /** the names of those in its sockets */
  supports: string[];
  /** the numbers are for one use, not a second, since you don't repeat it */
  once?: boolean;
  /** a second, damage over time included */
  own: number;
  /** the same for one of its minions */
  minion: number;
  /** how many times the build says you have it */
  count: number;
  /** most minions of it at once, 0 when not limited that way */
  limit: number;
  /** of yours, or of the minion when that one does the damage */
  hit: number;
  hits: number;
  speed: number;
  cooldown: number;
  crit: number;
  bonus: number;
  chance: number;
  dots: Record<string, number>;
  types: Record<string, number>;
}
export interface EngineOpened {
  skills: EngineSkill[];
  /** slots whose piece could not be read */
  unread: string[];
  /** Eclipse is on, so the attacks you use count as ambushing */
  ambush?: boolean;
  /** lines of the uniques you wear that are in no number, by slot */
  silent?: Record<string, string[]>;
  /** what is ticked as so in a fight, by you or in the build itself */
  states?: string[];
  /** the most Shades you can have then */
  shades?: number;
  /** and your maximum Darkness */
  darkness?: number;
  level: number;
  attributes?: Record<"Str" | "Dex" | "Int", EngineAttribute>;
  /** what keeps the character alive */
  stats: EngineStats;
}
export interface EngineStats {
  life: number;
  shield: number;
  mana: number;
  ward: number;
  armour: number;
  evasion: number;
  /** percent, against monsters of its level */
  evade: number;
  deflect: number;
  block: number;
  /** percent taken off a usual physical hit */
  phys: number;
  fire: number;
  cold: number;
  lightning: number;
  chaos: number;
  /** the biggest hit of each kind it lives through */
  maxPhys: number;
  maxFire: number;
  maxCold: number;
  maxLightning: number;
  maxChaos: number;
  /** damage from usual hits it takes before it dies, on average */
  pool: number;
  regen: number;
  spirit: number;
  spiritLeft: number;
}
/** An attribute you would be short of with a piece on */
export interface EngineLack {
  attr: "Str" | "Dex" | "Int";
  have: number;
  need: number;
  /** how much you are short of it now */
  before: number;
  /** what would be switched off that works now, the furthest off first */
  off: string[];
}
/** One attribute, with everything you wear and socket */
export interface EngineAttribute {
  have: number;
  /** the most that anything of yours asks for */
  need: number;
  /** what is switched off for want of it, the furthest off first */
  off: string[];
  /** passive points you gave to it that could go to another one */
  nodes: number;
}

export interface AskOpen extends Omit<EngineBuild, "code"> {
  do: "open";
  xml: string;
}
/** One gem of a skill in, out or both; or one it has at another level */
export interface GemSwap {
  /** the skill whose sockets these are, when it isn't the one asked about */
  group?: number;
  off?: string;
  on?: string;
  /** `on` is there already and goes to this level */
  level?: number;
  /** or to this much quality */
  quality?: number;
}
/** Passive points taken and given back */
export interface PointSwap {
  /** [point, weapon set], 0 for both sets */
  on?: Array<[number, number]>;
  off?: number[];
}
export interface RuneSwap {
  slot: string;
  /** "None" takes one out */
  rune: string;
  /** the socket, from 1; left out it is the first empty one */
  at?: number;
  /** an orb adds a socket for it first */
  more?: boolean;
}
export interface EngineSupport {
  name: string;
  more: number;
  /** one of a kind, sold by its name */
  lineage?: boolean;
}

/** One of so many parts of the long search, counted from 0 */
export interface SupportPart {
  at: number;
  of: number;
}

/** Another skill in this one's place, on the same gear, tree and supports */
export interface EngineOther {
  name: string;
  own: number;
  /** how many of the supports work with it */
  fits: number;
  cooldown: number;
  types: Record<string, number>;
  dots: Record<string, number>;
}

/** A buff that is always on, tried beside all you have */
export interface EngineBuff {
  name: string;
  level: number;
  /** Spirit it takes */
  spirit: number;
  more: number;
  /** the same for how much raw damage it takes to kill you */
  tougher: number;
}
/** The build with some buffs switched off */
export interface EngineWithout {
  /** Spirit that frees */
  spirit: number;
  more: number;
  tougher: number;
}
export interface BuffTry {
  on: string;
  /** what you have to spare */
  spirit: number;
}

/** What runs out, comes back and moves you while you use one skill */
export interface EngineVitals {
  life: number;
  shield: number;
  mana: number;
  /** below 0 when your buffs ask for more than you have */
  spiritLeft: number;
  /** mana for one use, and a second while you keep using it */
  cost: number;
  spend: number;
  lifeSpend: number;
  /** all of these a second */
  manaRegen: number;
  manaLeech: number;
  manaHit: number;
  lifeRegen: number;
  lifeLeech: number;
  lifeHit: number;
  recharge: number;
  /** seconds without damage before it starts */
  delay: number;
  shieldRegen: number;
  shieldLeech: number;
  /** 1.1 = 10% faster than bare */
  move: number;
  stun: number;
  pool: number;
  speed: number;
  crit: number;
  chance: number;
  cooldown: number;
  /** seconds the skill's effect stays */
  lasts: number;
  /** in metres */
  reach: number;
  evade: number;
  maxPhys: number;
  maxFire: number;
  maxCold: number;
  maxLightning: number;
  maxChaos: number;
  damage: number;
}
/** One change to try; none of them is how things are now */
export interface VitalTry {
  line?: string;
  gem?: GemSwap;
  points?: PointSwap;
}

export interface BaseSwap {
  slot: string;
  /** "Plate Piercer" */
  name: string;
}
export interface CatalystSwap {
  slot: string;
  /** "Reaver", without "Catalyst" */
  name: string;
}

/** One of several changes that are tried on top of each other */
export type EngineChange =
  | ["rune", RuneSwap]
  | ["wear", EnginePiece]
  | ["catalyse", CatalystSwap]
  /** a passive point on your amulet */
  | ["instil", string]
  | ["socket", GemSwap];

/** The passive tree of the game's own patch, as Path of Building names it. It
 * goes with the engine and passive-tree.json; a build on another can't be worked out. */
export const TREE_NOW = "1_0";
/** "0.5" of a tree that isn't the game's own any more, "" for one that is */
export const olderPatch = (version: string | undefined) => {
  const tree = version?.replace(/[^\d_].*/, "");
  return tree && tree !== TREE_NOW ? tree.replace("_", ".") : "";
};
/** How the engine's answer starts for such a build */
export const MADE_FOR = "Made for patch ";

/** What can be asked about a skill, one answer for each in the list */
export type SkillAsk =
  | { do: "compare"; list: EnginePiece[][] }
  /** the same for how much raw damage it takes to kill you */
  | { do: "guard"; list: EnginePiece[][] }
  /** what these pieces would switch off for want of an attribute */
  | { do: "lacks"; list: EnginePiece[][] }
  /** "10% increased Attack Speed"; the lines of one mod have a line break between */
  | { do: "lines"; list: string[] }
  | { do: "linesGuard"; list: string[] }
  | { do: "gems"; list: GemSwap[] }
  | { do: "points"; list: PointSwap[] }
  | { do: "pointsGuard"; list: PointSwap[] }
  /** one rune in an empty socket of what you wear, or in the place of another */
  | { do: "runes"; list: RuneSwap[] }
  | { do: "runesGuard"; list: RuneSwap[] }
  /** passive points by name, instilled in your amulet in place of its own;
   * "" is none */
  | { do: "instil"; list: string[] }
  | { do: "instilGuard"; list: string[] }
  /** one more thing that is so in a fight, or one less if it counts already */
  | { do: "states"; list: string[] }
  | { do: "statesGuard"; list: string[] }
  /** what you wear on another base, with the mods, quality and runes it has */
  | { do: "rebase"; list: BaseSwap[] }
  | { do: "rebaseGuard"; list: BaseSwap[] }
  /** a ring or your amulet at 20% quality of one catalyst, in place of what it has */
  | { do: "catalyse"; list: CatalystSwap[] }
  | { do: "catalyseGuard"; list: CatalystSwap[] }
  /** everything in a list at once */
  | { do: "together"; list: EngineChange[][] }
  | { do: "togetherGuard"; list: EngineChange[][] }
  /** slots: the runes in each, "None" for an empty socket; for "Amulet" the
   * passive points instilled in it */
  | { do: "inside"; list: string[] }
  /** names of skills to try in its place */
  | { do: "skills"; list: string[] }
  /** buffs that take Spirit; false for one you can't use or pay for */
  | { do: "buffs"; list: BuffTry[] }
  /** names of buffs to switch off together, or "Buff/Support" for a support
   * alone; false when none is there */
  | { do: "without"; list: string[][] }
  /** what runs out and comes back, with each change */
  | { do: "vitals"; list: VitalTry[] }
  /** every support that fits; the list holds one thing of no meaning */
  | { do: "supports"; list: [null] | [SupportPart] };
export type AskSkill = SkillAsk & {
  group: number;
  active: number;
  /** how many minions of it you have */
  minions?: number;
  /** with the weapons of this set, whichever one the skill is used with */
  set?: number;
};
export interface AskRead {
  do: "read";
  text: string;
  old?: string;
  runes?: boolean;
}
export type EngineAsk = AskOpen | AskSkill | AskRead;
export type EngineAnswer<A extends EngineAsk> = A extends AskOpen
  ? EngineOpened
  : A extends { do: "supports" }
    ? [EngineSupport[]]
    : A extends { do: "inside" }
      ? string[][]
      : A extends { do: "skills" }
        ? Array<EngineOther | false>
        : A extends { do: "buffs" }
          ? Array<EngineBuff | false>
          : A extends { do: "without" }
            ? Array<EngineWithout | false>
            : A extends { do: "vitals" }
              ? Array<EngineVitals | false>
              : A extends { do: "lacks" }
                ? Array<EngineLack[] | false>
                : A extends AskSkill
                  ? /** 0.1 = 10% more; false when it can't be worked out */
                    Array<number | false>
                  : Record<string, number | string | undefined>;

/** What a page sends: the build every time, since the engine may have been closed */
export interface DamageAsk {
  build: EngineBuild;
  ask?: AskSkill;
}
export type DamageAnswer =
  | {
      ok: true;
      opened: EngineOpened;
      said?: Array<
        | number
        | false
        | string[]
        | EngineSupport[]
        | EngineOther
        | EngineBuff
        | EngineWithout
        | EngineLack[]
        | EngineVitals
      >;
    }
  | { ok: false; error: string };

/** The campaign's elemental resistance penalty at a character level, the way
 * Path of Building ties levels to acts: none in act 1, 10% more each act after,
 * 60% once the campaign is over */
export function actPenalty(level: number): number {
  const starts = [1, 16, 33, 46, 54, 61, 65];
  const act = starts.filter((at) => level >= at).length || 1;
  return -10 * (act - 1);
}
/** below this a code that names no penalty was most likely made in Path of
 * Building, which counts the endgame's by default */
export const PENALTY_LEVEL = 65;
