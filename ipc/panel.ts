/** What the separate price window shows. The overlay works it out, the window only draws it. */
export interface PanelState {
  item: null | {
    /** as the game copied it */
    text: string;
    /** a web address, or empty */
    icon: string;
    rarity: string;
    category: string;
    name: string;
    base: string;
    stats: Array<{ text: string; tier: number | null; strong: boolean }>;
    res: Array<{ el: string; gain: number; after: number }>;
  };
  theme: string;
  unreadable: boolean;
  /** the name on it, when the text is fine but the app doesn't know the item */
  unknown?: string;
  /** pasted on the page, so its price tag is what the seller asks */
  pasted: boolean;
  /** when it was checked; a new number means a new check */
  at: number;
  /** it was read in as a piece you wear, so nobody asked for its page */
  readIn?: boolean;
  tone: string;
  label: string;
  why: string;
  price: string;
  range: string;
  quick: string;
  /** the same price in numbers, all in exalted */
  deal: null | {
    list: number;
    quick: number;
    low: number;
    mid: number;
    count: number;
    trust: "good" | "fair" | "thin";
    listed: boolean;
    notes: string[];
    /** how much a point of better mods adds to the price, from the listings */
    slope?: number;
    /** nothing as good was up, so it is somewhere in here */
    span?: [number, number];
    /** set by you */
    own?: boolean;
    /** the list price before your own sales had a say, and what they said */
    raw?: number;
    lesson?: string;
  };
  /** what the listings were compared on */
  basis: string[];
  /** how many like it were put up in the past day */
  total24: number | null;
  /** yours beside the nearest listings */
  versus: null | {
    /** nothing close was up: weaker ones of the past day, or only older ones */
    wide: "" | "mods" | "week";
    cols: Array<{ price: string; age: string; old: boolean; side: string }>;
    rows: Array<{
      name: string;
      mine: string;
      cells: Array<{
        text: string;
        off: string;
        side: "ahead" | "behind" | "even";
      }>;
    }>;
    say: string;
  };
  /** how the price moved since an earlier day or hour */
  trend: string;
  /** whether to craft on it, one line */
  craft: string;
  busy: boolean;
  error: string;
  /** listings can be fetched for this item */
  canSearch: boolean;
  rows: Array<{
    price: string;
    /** the same in the currency the suggested price uses, when it differs */
    same: string;
    age: string;
    seller: string;
    mine: boolean;
    /** 0 to 1, how much of what counts it shares with yours */
    like: number | null;
    better: boolean;
    old: boolean;
  }>;
  lookedUpAt: number | null;
  checked: Array<{
    key: string;
    name: string;
    /** its main mods in one line */
    mods: string;
    call: string;
    price: string;
    current: boolean;
  }>;
  /** your listings, the ones to act on first */
  selling: Array<{
    key: string;
    name: string;
    mods: string;
    /** its own name got lost, so tell it by when it was first seen */
    bare: boolean;
    since: string;
    price: string;
    age: string;
    advice: string;
    act: boolean;
  }>;
  total: string;
  rates: string;
  /** the next points on the passive tree, when a build is being followed */
  next: Array<{ key: string; name: string; points: string; about: string[] }>;
  mine: boolean;
  overGame: boolean;
  checkMode: boolean;
}

export type PanelAction =
  | { do: "search" }
  | { do: "pick" | "forget" | "took" | "sold"; key: string }
  /** an item copied somewhere else, such as on the trade site */
  | { do: "paste"; text: string }
  | { do: "clear" }
  | { do: "mine" | "over-game"; on: boolean };

export type PanelMessage =
  | { type: "state"; state: PanelState }
  | { type: "window"; opacity: number; onTop: boolean };

/** What the window asks of the app itself */
export type PanelCommand =
  | { type: "act"; act: PanelAction }
  | { type: "drag" | "resize" | "drop" | "close" }
  | { type: "opacity"; value: number }
  | { type: "on-top"; on: boolean };
