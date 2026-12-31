/** What the app itself knows about how each part is doing, for the check-up page */
export interface Health {
  version: string;
  os: string;
  game: "waiting" | "attached" | "no-access";
  /** the game was in front at least once, so the hotkeys were asked for */
  gameFocusedOnce: boolean;
  /** the game window in pixels; null = not found */
  size: { width: number; height: number } | null;
  screens: Array<{ width: number; height: number; scale: number }>;
  copyKey: string;
  overlayKey: string;
  failedKeys: string[];
  presses: number;
  lastCopy: null | { ok: boolean; name?: string; at: number };
  /** what the overlay made of the last item */
  price: null | {
    at: number;
    unreadable: boolean;
    label: string;
    price: string;
    listings: number;
    busy: boolean;
    error: string;
  };
  /** the trade site's longest limit on searches; null before the first one */
  trade: null | {
    at: number;
    used: number;
    of: number;
    /** how long the limit counts, in seconds */
    window: number;
    /** used, but not by this app; null while it hasn't run for long enough */
    others: number | null;
    /** breaks the site asked for since the start */
    breaks: number;
  };
  screen: null | Look;
  sheet: null | Look;
  /** what the overlay could price of the last look at the screen */
  priced: null | { at: number; names: number; priced: number };
  log: { on: boolean; found: boolean; at: number | null };
  /** the overlay's page is loaded and connected */
  overlay: boolean;
  /** the start of the app's own log, private parts already out */
  lines: string;
}

/** One press that read the screen */
export interface Look {
  at: number;
  ok: boolean;
  /** the picture came out black */
  blank?: boolean;
  /** names or words found */
  found?: number;
  kind?: string;
  /** the panel's rows or the tooltip's lines as they were read, for a report
   * when nothing came of them. Nothing else on the screen. */
  saw?: string[];
  ms?: number;
  why?: string;
}
