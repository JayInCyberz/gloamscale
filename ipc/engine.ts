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
}
export interface EngineSkill {
  name: string;
  /** the gem it comes from */
  gem?: string;
  group: number;
  active: number;
  /** weapon set */
  set: number;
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
  level: number;
}

export interface AskOpen extends Omit<EngineBuild, "code"> {
  do: "open";
  xml: string;
}
export interface AskCompare {
  do: "compare";
  group: number;
  active: number;
  /** how many minions of it you have */
  minions?: number;
  /** with the weapons of this set, whichever one the skill is used with */
  set?: number;
  sets: EnginePiece[][];
}
export interface AskLines {
  do: "lines";
  group: number;
  active: number;
  minions?: number;
  /** "10% increased Attack Speed" */
  lines: string[];
}
export interface AskRead {
  do: "read";
  text: string;
  old?: string;
  runes?: boolean;
}
export type EngineAsk = AskOpen | AskCompare | AskLines | AskRead;
export type EngineAnswer<A extends EngineAsk> = A extends AskOpen
  ? EngineOpened
  : A extends AskCompare | AskLines
    ? /** 0.1 = 10% more; false when it can't be worked out */
      Array<number | false>
    : Record<string, number | string | undefined>;

/** What a page sends: the build every time, since the engine may have been closed */
export interface DamageAsk {
  build: EngineBuild;
  compare?: Omit<AskCompare, "do">;
  lines?: Omit<AskLines, "do">;
}
export type DamageAnswer =
  | {
      ok: true;
      opened: EngineOpened;
      compared?: Array<number | false>;
      lines?: Array<number | false>;
    }
  | { ok: false; error: string };
