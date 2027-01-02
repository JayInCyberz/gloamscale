// Settings of the Gloamscale panels. Imports nothing that needs the config, so
// it can load early.
import type { GearRead, GearSeen } from "./gear-read";
import type { Rest } from "./damage";
import type { Reading } from "./progress";
import { emptyPurse, type Goal, type Pace, type Purse } from "./goals";
import type { Craft } from "./craft-log";
import type { Lifts } from "./coins";
import type { Deal } from "./deals";
import type { Death } from "./deaths";
import type { Recap } from "./recap";
import type { Wrong } from "./wrong";
import type { OwnPrice } from "./own";
import type { Plan } from "./plan";
import type { Theme } from "./themes";
import type { MapRun } from "./where";
import { emptyLedger, type Ledger } from "./ledger";

export const ELEMENTS = ["cold", "chaos", "lightning", "fire"] as const;
export type Element = (typeof ELEMENTS)[number];
export const RES_CAP = 75;
/** the build's guide aims for 30 to 40%, so chaos past this is not chased */
export const CHAOS_GOAL = 30;

/** 0 = useless, 5 = needed now. How short each resistance is counts on top, so
 * none of them starts ahead of the others. */
export const DEFAULT_WEIGHTS: Record<string, number> = {
  coldRes: 4,
  chaosRes: 3,
  lightRes: 4,
  fireRes: 4,
  meleeLevel: 3,
  projLevel: 0,
  skillLevel: 0,
  minionLevel: 0,
  physPct: 3,
  flatPhys: 3,
  flatLight: 3,
  flatFire: 2,
  flatCold: 2,
  attackSpeed: 3,
  critDamage: 2,
  critChance: 3,
  darkness: 3,
  moveSpeed: 3,
  life: 2,
  es: 2,
  evasion: 2,
  armourStat: 0,
  spirit: 1,
  int: 1,
  dex: 1,
  str: 1,
  allAttr: 1,
  rarity: 0,
  mana: 0,
  accuracy: 1,
  spellDmg: 0,
  castSpeed: 0,
  attackEle: 0,
  extraDmg: 0,
  typeDmg: 0,
  minionDmg: 0,
};

/** How you play a character, as far as its gear and skills can't say it */
export interface PlayConfig {
  /** the skill your damage comes from; null = as the import says, or a guess */
  main: string | null;
  /** self-found: no trading */
  ssf: boolean;
  /** hardcore: one death ends it */
  hard: boolean;
  /** which enemy your damage is counted against; missing: map bosses under level 85, pinnacle bosses from there on */
  enemy?: "None" | "Boss" | "Pinnacle";
  /** what the tree goes by; missing means damage and survival together */
  treeBy?: "priorities" | "damage";
  /** how many minions of a skill you have, when you said so */
  minions?: Record<string, number>;
  /** what is usually so in a fight and counts everywhere, see fight-states.ts */
  states?: string[];
  /** how many Shades repeat your attacks while Eclipse lasts; missing: all you can have */
  shades?: number;
  /** the priorities the app filled in last, to tell them from yours */
  auto?: Record<string, number>;
  /** what those were worked out for on the whole build, when they were */
  worked?: string;
}

export interface WornItem {
  slot: string;
  name: string;
  mods: ScoredMod[];
  /** the rest is missing on items saved by version 1.0 */
  base?: string;
  category?: string;
  rarity?: string;
  quality?: number;
  corrupted?: boolean;
  /** weapons only, since version 1.11: see damage.ts */
  damage?: {
    phys: number;
    ele: number;
    aps: number;
    crit: number;
    bonus: number;
    chaos?: number;
    levels?: number;
    rest?: Rest;
  } | null;
  /** resistance from its runes, since version 1.13; they are lost with the piece */
  runes?: Partial<Record<Element, number>>;
  /** rune sockets */
  sockets?: { empty: number; current: number; max: number };
  /** known only when the source says which mods are prefixes and suffixes */
  open?: { prefixes: number; suffixes: number };
  /** how many mods a rare still takes, going by how many it has; since 1.190 */
  free?: number;
  /** a fractured mod: no Forgemark works on it any more */
  locked?: true;
  itemLevel?: number;
  /** as copied, since 1.57; not on what came with the import, its code has that */
  text?: string;
}

export interface GemInfo {
  name: string;
  level: number;
  quality: number;
}
export interface SkillInfo extends GemInfo {
  supports: string[];
  sets: number[];
}

/** What a Path of Building code says about the character, apart from the gear */
export interface CharacterInfo {
  importedAt: number;
  level: number;
  className: string;
  ascendancy: string;
  stats: Record<string, number>;
  skills: SkillInfo[];
  /** the skills of the group its damage is worked out for; missing before 1.55 */
  main?: string[];
  /** the code names no resistances, so yours stayed as they were */
  noRes?: true;
  /** items the code holds that could not be read */
  unread: string[];
  /** what sits in the tree's jewel sockets; missing when read before 1.39 */
  jewels?: WornJewel[];
  /** flasks and charms; missing when read before 1.239 */
  belt?: BeltItem[];
  /** the mods of each Prospero's Coin; missing when read before 1.85 */
  coins?: string[][];
  /** the Path of Building code itself, for the damage engine; missing before 1.57 */
  code?: string;
  /** the slots that had something in them then */
  geared?: string[];
  /** the code left out the campaign's bonuses, so they were added */
  bonuses?: true;
  /** passive points the code's tree uses, the weapon sets' shared ones once;
   * missing when the tree couldn't be counted */
  treePoints?: number;
  /** of those, the ones that count for weapon set I or II only */
  setPoints?: [number, number];
  /** the code named no resistance penalty for the campaign, so this one was counted */
  penalty?: number;
  /** made from what you read in off the game: whose tree and supports it goes
   * by, "" when the tree is your own */
  made?: string;
  /** what it was made from, see inputsOf; missing before 1.263 */
  madeOf?: string;
  /** not you but the build on the planner; never saved */
  planned?: true;
}
/** a flask or charm you use */
export interface BeltItem {
  base: string;
  /** the name of a unique one */
  unique?: string;
}
export interface WornJewel {
  /** the socket, a point of the tree */
  node: number;
  name: string;
  base: string;
  rarity: string;
  lines: string[];
}

/** points of one weapon set, or of all sets */
export type Lane = 0 | 1 | 2 | 3;
/** One passive tree as Path of Building saves it */
export interface TreeSpec {
  title: string;
  /** "1_0" */
  version: string;
  /** the class number and ascendancy id the game uses: 4 and "Shadow1" */
  classId: number;
  ascendancy: string;
  /** every point, those of a weapon set too */
  nodes: number[];
  /** the points that count for one weapon set only */
  sets: Partial<Record<1 | 2 | 3, number[]>>;
  /** what the attribute points are set to */
  attrs: Record<number, "Strength" | "Dexterity" | "Intelligence">;
}
export interface TargetTree {
  /** "SiahZ, 22 Dec 2026" */
  name: string;
  importedAt: number;
  specs: TreeSpec[];
  pick: number;
}

/** One piece of the build you follow, cut down to what gets compared */
export interface GuidePiece {
  slot: string;
  name: string;
  base: string;
  rarity: string;
  category?: string;
  mods: Array<{ key: string; value: number }>;
  /** the whole item as the game copies it, since 1.64 */
  text?: string;
  /** you changed it on the planner */
  own?: true;
}
export type MapRule = "never" | "fine";

export interface GuideBuild {
  /** stays the same when a newer version is read; missing means importedAt */
  id?: string;
  name: string;
  importedAt: number;
  className: string;
  ascendancy: string;
  /** many guides keep one set for each stage */
  skillSets: Array<{
    title: string;
    skills: SkillInfo[];
    /** the skills of the group the build's damage is worked out for */
    main: string[];
    /** which one of the code it is; missing before 1.64 */
    at?: number;
    /** you changed it on the planner */
    own?: true;
  }>;
  skillPick: number;
  gearSets: Array<{
    title: string;
    gear: GuidePiece[];
    unread: string[];
    at?: number;
  }>;
  gearPick: number;
  /** the code it came from: jewels and settings the planner doesn't show */
  code?: string;
  level?: number;
  /** ticked by hand; a fresh import of your character clears it */
  done: string[];
}

export interface LootConfig {
  /** how much the base filter hides, 0 shows the most; null = by level */
  strict: number | null;
  /** highlight rare gear the build wears */
  gear: boolean;
  /** hide gear your class can't use, unless it could sell; missing means yes */
  own?: boolean;
  /** from maps on, only what can be worth this many exalted lights up; 0 is off, missing means 10 */
  minEx?: number;
  /** drops that bring more in chaos, see coins.ts */
  lifts?: Lifts;
  /** white bases you picked to craft on, from this item level */
  crafts?: { bases: string[]; level: number };
  /** weapon bases that do far more for your build, as last worked out */
  special?: { char: GloamConfig["charId"]; bases: string[] };
  /** the game's folder, when it is not in the usual place */
  folder: string;
  /** why the app could not write it by itself; gone after a save that worked */
  failed?: string;
  /** what the last saved filter was made from */
  saved: {
    at: number;
    /** the step of every drop, and of "unique: base" and "white: base" */
    tiers: Record<string, number>;
    choices: string;
    /** those that went by your own price; missing before 1.48 */
    own?: string[];
    /** priced by you, but not a name the filter knows */
    unknown?: string[];
    /** what the build was still missing; missing before 1.64 */
    wanted?: string;
  } | null;
}

/** Where the followed build came from, to look for changes later */
export interface Follow {
  link: string;
  name: string;
  /** you copied the code, as the app may not fetch it: only you can look again */
  copied?: true;
  /** the last look that worked */
  checkedAt: number;
  /** tells one state of the build from the next */
  mark: string;
  /** the build as it is now, until you take it over or not */
  news: { at: number; lines: string[]; mark: string; code: string } | null;
}

/** A build you put aside, with everything that belongs to it */
export interface SavedPlan {
  at: number;
  guide: GuideBuild;
  tree: TargetTree | null;
  follow: Follow | null;
  /** its loot filter; the folder is the same for all */
  loot?: Omit<LootConfig, "folder" | "failed">;
}
/** What the planner remembers */
export interface PlannerConfig {
  /** your other builds, the last one you had open first */
  shelf: SavedPlan[];
  /** what a search found, by slot and step; a day old at most */
  found: Record<string, FoundPrice>;
}
export interface FoundPrice {
  at: number;
  /** what was asked for, so a changed aim doesn't keep an old price */
  asked: string;
  /** the cheapest one that is good enough, in exalted */
  ex: number | null;
  price: string;
  has: string[];
  link: string;
  /** how many listings there were */
  total: number;
}

/** What each character has of its own; everything else is shared */
export const PER_CHAR = [
  "progress",
  "panelStats",
  "res",
  "useCaps",
  "weights",
  "worn",
  "campaignDone",
  "mapRules",
  "level",
  "character",
  "budgetEx",
  "planEx",
  "farmTier",
  "myTree",
  "readJewels",
  "readSkills",
  "readBelt",
  "readCoins",
  "targetTree",
  "guide",
  "follow",
  "myLink",
  "loot",
  "goals",
  "play",
  "planner",
] as const;
export type Defaults = Pick<GloamConfig, (typeof PER_CHAR)[number]>;
export interface SavedChar {
  id: string;
  /** as in the game; "" until you say it */
  name: string;
  className: string;
  /** null for the one in use: its data is in the settings themselves */
  data: Partial<Defaults> | null;
}

export interface AtlasConfig {
  /** the farm to plan for, null = the best one for you now */
  farm: string | null;
  /** the points you marked, of all atlas trees */
  taken: number[];
  /** points you said are still locked in your game */
  shut: number[];
  /** steps of the endgame paths you ticked off, see endgame.ts */
  done?: string[];
  /** the league path you chose to work on, null = the app's pick */
  path?: string | null;
  /** your faction and the Power of your last armies, the newest last */
  war?: { side: string; armies: number[] };
  /** rooms of the Vaal Temple you picked to place, see temple.ts */
  temple?: string[];
}

export interface PriceAlert {
  ns: "ITEM" | "UNIQUE";
  name: string;
  variant?: string;
  /** tell me when it falls to the price, or rises to it */
  when: "falls" | "rises";
  amount: number;
  currency: "exalted" | "chaos" | "divine";
  /** set once it got there; it stays quiet until you turn it on again */
  hit: { at: number; ex: number } | null;
}

/** The whisper popup and its one-line answers */
export interface TradeConfig {
  popup: boolean;
  /** plain whispers too, not only offers */
  others: boolean;
  thanks: string;
  wait: string;
  inviteKey: string | null;
  tradeKey: string | null;
  thanksKey: string | null;
  waitKey: string | null;
  hideoutKey: string | null;
  dismissKey: string | null;
  /** where you dragged it, in % of the screen; null = top centre */
  place: { x: number; y: number } | null;
}

/** new: never done; later: put off, Home reminds of it */
export type Setup = "new" | "later" | "done";

export interface GloamConfig {
  setup: Setup;
  ledger: Ledger;
  trade: TradeConfig;
  res: Record<Element, number | null>;
  /** life, energy shield and the like off the character panel, as long as no
   * character is read in; with one they are its own */
  panelStats?: Record<string, number>;
  /** the numbers of each time you were read in, oldest first */
  progress: Reading[];
  useCaps: boolean;
  weights: Record<string, number>;
  /** the four resistances start level since 1.99, see levelRes in kit.ts */
  levelRes?: true;
  play: PlayConfig;
  worn: WornItem[];
  /** reading your gear in from the game, piece by piece */
  gearRead?: GearRead | null;
  /** what the last round took in, for the check-up */
  gearSeen?: GearSeen;
  /** jewels read in that way; a build code has its own */
  readJewels?: WornJewel[];
  /** flasks and charms read in that way */
  readBelt?: BeltItem[];
  /** the mods of each Prospero's Coin read in that way */
  readCoins?: string[][];
  /** skills you named or read in; level 0: not known, no supports: not said */
  readSkills?: SkillInfo[];
  /** below this many exalted an item is not worth a stash slot */
  minSellEx: number;
  campaignDone: string[];
  /** waystone mods by their stat: one you never run, or one that is no bother */
  mapRules: Record<string, MapRule>;
  level: number;
  tab: string;
  /** pages you put on Home, see nav.ts */
  pins: string[];
  watch: string[];
  alerts: PriceAlert[];
  character: CharacterInfo | null;
  /** most to spend on one upgrade, in exalted */
  budgetEx: number;
  /** most to spend on the whole gear plan, in exalted */
  planEx: number;
  /** highest waystone tier you can run, null = guess it from the level */
  farmTier: number | null;
  /** small price tag at the cursor */
  quickKey: string | null;
  /** prices beside the rewards of a Remnant, or for the Ritual favour under the cursor */
  screenKey: string | null;
  /** the price check key also starts check mode: one press per item, no Ctrl */
  checkMode: boolean;
  /** mouse button that checks an item in check mode: 3 middle, 4 back, 5 forward */
  checkButton: number | null;
  /** the look of every window, see themes.ts */
  theme: Theme;
  /** pictures from the game, loaded while you look at them */
  art: boolean;
  /** how solid the overlay is, 0.3 to 1 */
  opacity: number;
  /** what this character saves for, the first one first */
  goals: Goal[];
  purse: Purse;
  /** finished farming sessions, oldest first */
  paces: Pace[];
  /** what each session came to, newest first */
  recaps: Recap[];
  /** what a white base went for when you last checked one, in exalted */
  basePrices: Record<string, { ex: number; at: number }>;
  /** prices you said are wrong, until you copy them */
  wrong: Wrong[];
  /** prices you set yourself, newest first; they win until you clear them */
  ownPrices: OwnPrice[];
  /** the last game update the app saw, and whether you looked at it */
  patch: { patch: string; at: number; seen: boolean } | null;
  /** the newest of GGG's notes you have looked at, by its number */
  notesSeen: number;
  /** the version of this app whose news you have seen; "" before 1.344 */
  appSeen: string;
  /** what you have time for tonight */
  plan: Plan | null;
  crafts: Craft[];
  /** bought to sell on, newest first */
  deals: Deal[];
  /** gold for exchange fees; null = you never said */
  gold: number | null;
  /** newest first, of every character */
  deaths: Death[];
  /** where you dragged them, in % of the screen; null = their usual place */
  checkAt: { x: number; y: number } | null;
  settingsAt: { x: number; y: number } | null;
  /** an item with a price tag is your own listing, so say how to reprice it */
  tagsAreMine: boolean;
  /** the share of the trade site's searches left for the game's own market */
  leaveRoom: number;
  /** your own sales move the prices */
  learn: boolean;
  /**
   * the small tag in the game, everything else on the browser page;
   * off = the full card over the game, as before 1.21
   */
  glance: boolean;
  /** open the browser page when the app starts and none is open */
  openPage: boolean;
  /** the browser page turns to the item sheet on every check */
  followChecks: boolean;
  /** and to a boss's sheet when you walk into the fight */
  followBosses: boolean;
  /** the maps you ran, oldest first, see where.ts */
  mapRuns: MapRun[];
  /** the waystone mods those runs had, in the order they came up */
  mapMods: string[];
  /** with the price window open, also show prices over the game */
  overGame: boolean;
  /** your passive tree, and when it was read */
  /** `first`: marked in one press, the followed build's points for your level */
  myTree: { spec: TreeSpec; at: number; first?: true } | null;
  targetTree: TargetTree | null;
  guide: GuideBuild | null;
  follow: Follow | null;
  planner: PlannerConfig;
  /** the poe.ninja page of your own character */
  myLink: string;
  loot: LootConfig;
  atlas: AtlasConfig;
  chars: SavedChar[];
  charId: string;
  /** names from the game's log that are other players */
  notMine: string[];
  /** reads the open character panel off the screen */
  sheetKey: string | null;
  /** search everything */
  findKey: string | null;
  /** types the game's own command that reads the loot filter again */
  reloadKey: string | null;
  /** the last look at the character panel, so it can be undone */
  sheet: {
    at: number;
    char: string;
    changes: Array<{ what: string; from: number | null; to: number }>;
    before: {
      res: Record<Element, number | null>;
      level: number;
      stats?: Record<string, number>;
    };
    unclear: Element[];
    /** Strength, Dexterity and Intelligence were read as well */
    attrs?: boolean;
  } | null;
  /** write the loot filter again for another character or build, or some levels later */
  autoLoot: boolean;
  /** who the filter in the game's folder was made for; null = none yet */
  filterOf: { char: string; level: number; build?: string } | null;
}

export const defaultGloam = (): GloamConfig => ({
  setup: "new",
  ledger: emptyLedger(),
  trade: {
    popup: true,
    others: false,
    thanks: "ty",
    wait: "one sec",
    inviteKey: null,
    tradeKey: null,
    thanksKey: null,
    waitKey: null,
    hideoutKey: null,
    dismissKey: null,
    place: null,
  },
  res: { cold: null, chaos: null, lightning: null, fire: null },
  panelStats: {},
  progress: [],
  useCaps: true,
  weights: { ...DEFAULT_WEIGHTS },
  levelRes: true,
  play: { main: null, ssf: false, hard: false },
  worn: [],
  minSellEx: 1,
  leaveRoom: 1 / 3,
  campaignDone: [],
  mapRules: {},
  level: 1,
  tab: "home",
  pins: [],
  watch: [],
  alerts: [],
  character: null,
  budgetEx: 20,
  planEx: 60,
  farmTier: null,
  quickKey: "Ctrl + Minus",
  screenKey: "Ctrl + 0",
  checkMode: true,
  checkButton: 3,
  theme: "eclipse",
  art: true,
  opacity: 1,
  goals: [],
  purse: emptyPurse(),
  paces: [],
  recaps: [],
  basePrices: {},
  wrong: [],
  ownPrices: [],
  plan: null,
  patch: null,
  notesSeen: 0,
  appSeen: "",
  crafts: [],
  deals: [],
  gold: null,
  deaths: [],
  checkAt: null,
  settingsAt: null,
  tagsAreMine: true,
  learn: true,
  glance: true,
  openPage: true,
  followChecks: true,
  followBosses: true,
  mapRuns: [],
  mapMods: [],
  overGame: true,
  myTree: null,
  targetTree: null,
  guide: null,
  follow: null,
  planner: { shelf: [], found: {} },
  myLink: "",
  loot: { strict: null, gear: true, folder: "", saved: null },
  atlas: { farm: null, taken: [], shut: [] },
  chars: [{ id: "main", name: "", className: "", data: null }],
  charId: "main",
  notMine: [],
  sheetKey: "Ctrl + 9",
  findKey: "Ctrl + K",
  reloadKey: "Ctrl + 8",
  sheet: null,
  autoLoot: true,
  filterOf: null,
});

export interface ScoredMod {
  text: string;
  key: string | null;
  els: Element[];
  value: number;
  /** 0-1, share of the best roll in the game */
  quality: number;
  demand: number;
  tier?: number;
  /** built into the base: no orb puts it there or takes it away */
  implicit?: true;
}

/** every attack uses one of these, and "all Skills" is everybody's */
export const ALL_SKILLS = /to Level of all (Attack )?Skills$/;

/** and this counts for attacks and spells alike */
export const SKILL_SPEED = /increased Skill Speed$/;

/** "left ring" inside a sentence, but "Set I main hand" keeps its capitals */
/** gloves and boots are worn as a pair: "your gloves have", "your belt has" */
export const isPair = (slot: string) => /^(gloves|boots)$/i.test(slot);
export const slotWords = (slot: string) =>
  slot.startsWith("Set ") ? slot : slot.toLowerCase();
