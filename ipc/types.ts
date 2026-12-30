import type { PanelAction, PanelState } from "./panel";

export interface HostConfig {
  shortcuts: ShortcutAction[];
  restoreClipboard: boolean;
  clientLog: string | null;
  gameConfig: string | null;
  overlayKey: string;
  logKeys: boolean;
  windowTitle: string;
  language: string;
  readClientLog: boolean;
  libraryAlpha: boolean;
  libraryOutputPath: string | null;
  initialDelay: number;
  hideOverlayOnBlur: boolean;
  check: CheckMode | null;
  /** open the browser page once after the start when none is open */
  openPage: boolean;
}

/** One press starts it, then each item takes one press with no Ctrl held */
export interface CheckMode {
  /** the shortcut that starts it */
  start: string;
  /** keys that work alone while it is on */
  fullKey: string | null;
  tagKey: string | null;
  /** mouse button for the small tag: 3 middle, 4 back, 5 forward */
  button: number | null;
}

export interface ShortcutAction {
  shortcut: string;
  keepModKeys?: true;
  action:
    | {
        type: "copy-item";
        focusOverlay?: boolean;
        target: string;
      }
    | {
        type: "ocr-text";
        target: "heist-gems";
      }
    | {
        type: "trigger-event";
        target: string;
      }
    | {
        type: "read-screen";
      }
    | {
        type: "read-sheet";
      }
    | {
        type: "find";
      }
    | {
        type: "chat";
        text: string;
      }
    | {
        type: "stash-search";
        text: string;
      }
    | {
        type: "toggle-overlay";
      }
    | {
        type: "test-only";
      };
}

export type UpdateInfo =
  /** off: this build has no release page to look at */
  | { state: "off" | "none" | "unreachable" | "done" }
  | { state: "ready"; version: string; mb: number; notes: string }
  | { state: "downloading"; version: string; percent: number }
  | { state: "installing"; version: string }
  | { state: "failed"; why: string };

export interface HostState {
  contents: string | null;
  version: string;
  updater: UpdateInfo;
}

export type IpcEvent =
  // events that have meaning only in Overlay mode:
  | IpcOverlayAttached
  | IpcFocusChange
  | IpcVisibility
  | IpcFocusGame
  | IpcOverlayRenderState
  | IpcHideExclusiveWidget
  | IpcTrackArea
  | IpcPopupArea
  // events used by any type of Client:
  | IpcSaveConfig
  | IpcUpdaterState
  | IpcGameLog
  | IpcClientIsActive
  | IpcLogEntry
  | IpcHostConfig
  | IpcWidgetAction
  | IpcItemText
  | IpcScreenRead
  | IpcSheetRead
  | IpcOcrText
  | IpcConfigChanged
  | IpcUserAction
  | IpcWriteToFile
  | IpcNotice
  | IpcCheckMode
  | IpcPanelState
  | IpcPanelAsk
  | IpcPanelOpen
  | IpcPanelAct
  | IpcSalesChanged
  | IpcReparseLog;

export type IpcEventPayload<
  Name extends IpcEvent["name"],
  T extends IpcEvent = IpcEvent,
> = T extends { name: Name; payload: infer P } ? P : never;

type IpcSalesChanged = Event<"MAIN->CLIENT::sales-changed">;

type IpcOverlayAttached = Event<"MAIN->OVERLAY::overlay-attached">;

type IpcFocusChange = Event<
  "MAIN->OVERLAY::focus-change",
  {
    game: boolean;
    overlay: boolean;
    usingHotkey: boolean;
  }
>;

type IpcVisibility = Event<
  "MAIN->OVERLAY::visibility",
  {
    isVisible: boolean;
  }
>;

type IpcFocusGame = Event<"OVERLAY->MAIN::focus-game">;

type IpcOverlayRenderState = Event<
  "OVERLAY->MAIN::render-state",
  {
    shouldShow: boolean;
  }
>;

type IpcHideExclusiveWidget = Event<"MAIN->OVERLAY::hide-exclusive-widget">;

type IpcTrackArea = Event<
  "OVERLAY->MAIN::track-area",
  {
    holdKey: string;
    closeThreshold: number;
    /** the open card was dragged elsewhere */
    moved?: boolean;
    from: { x: number; y: number };
    area: { x: number; y: number; width: number; height: number };
    dpr: number;
    /** a small tag: goes away with the cursor even in check mode */
    brief?: true;
  }
>;

/** where the whisper popup is; null = it is gone */
type IpcPopupArea = Event<
  "OVERLAY->MAIN::popup-area",
  { area: { x: number; y: number; width: number; height: number } | null }
>;

type IpcHostConfig = Event<"CLIENT->MAIN::update-host-config", HostConfig>;

type IpcClientIsActive = Event<
  "CLIENT->MAIN::used-recently",
  {
    isOverlay: boolean;
  }
>;

type IpcSaveConfig = Event<
  "CLIENT->MAIN::save-config",
  {
    contents: string;
    isTemporary: boolean;
  }
>;

type IpcConfigChanged = Event<
  "MAIN->CLIENT::config-changed",
  {
    contents: string;
  }
>;

type IpcLogEntry = Event<
  "MAIN->CLIENT::log-entry",
  {
    message: string;
  }
>;

type IpcWidgetAction = Event<
  "MAIN->CLIENT::widget-action",
  {
    target: string;
  }
>;

type IpcItemText = Event<
  "MAIN->CLIENT::item-text",
  {
    target: string;
    clipboard: string;
    item?: unknown;
    position: { x: number; y: number };
    focusOverlay: boolean;
  }
>;

type IpcOcrText = Event<
  "MAIN->CLIENT::ocr-text",
  {
    target: string;
    pressTime: number;
    ocrTime: number;
    paragraphs: string[];
  }
>;

/** Something with a name on it. Places are shares of the game window, 0 to 1. */
export interface ScreenLabel {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  text: string;
  /** colours of a label on the ground */
  ink?: [number, number, number];
  back?: [number, number, number];
  /** the runes of a Remnant recipe; the passed one works on later Remnants too */
  runes?: Array<{ name: string; passed: boolean }>;
}

export interface ScreenRead {
  /** hover: no names on screen but the tooltip of the item under the cursor */
  kind: "ground" | "remnant" | "hover";
  labels: ScreenLabel[];
  /** hover: the number under the item, its cost in Tribute at a Ritual */
  cost?: number | null;
}

type IpcScreenRead = Event<
  "MAIN->CLIENT::screen-read",
  | { state: "looking" }
  | { state: "failed"; why: string }
  | ({ state: "done" } & ScreenRead)
>;

/** One word off a picture, where it stands in pixels */
export interface SheetWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** What was on a picture of the character panel */
export interface SheetText {
  words: SheetWord[];
  /** the rows with a resistance, each read a second time on its own */
  rows: string[];
}
/** The open character panel, read once per press */
type IpcSheetRead = Event<
  "MAIN->CLIENT::sheet-read",
  | { state: "looking" }
  | { state: "failed"; why: string }
  | ({ state: "done" } & SheetText)
>;

type IpcGameLog = Event<
  "MAIN->CLIENT::game-log",
  {
    lines: string[];
  }
>;

type IpcNotice = Event<
  "MAIN->CLIENT::notice",
  {
    kind: "copy-failed" | "key-taken" | "search-copied";
    text: string;
  }
>;

type IpcCheckMode = Event<"MAIN->CLIENT::check-mode", { on: boolean }>;

type IpcPanelState = Event<"CLIENT->MAIN::panel-state", PanelState>;
type IpcPanelAsk = Event<"CLIENT->MAIN::panel-open", { open: boolean }>;
type IpcPanelOpen = Event<"MAIN->CLIENT::panel-open", { open: boolean }>;
type IpcPanelAct = Event<"MAIN->CLIENT::panel-act", PanelAction>;

type IpcReparseLog = Event<"CLIENT->MAIN::re-parse-log">;

type IpcUpdaterState = Event<"MAIN->CLIENT::updater-state", UpdateInfo>;

// Hotkeyable actions are defined in `ShortcutAction`.
// Actions below are triggered by user interaction with the UI.
type IpcUserAction = Event<
  "CLIENT->MAIN::user-action",
  | {
      action: "quit";
    }
  | {
      action: "stash-search";
      text: string;
    }
  | {
      /** one line for the game's chat, on one press of the player */
      action: "chat";
      text: string;
    }
>;

type IpcWriteToFile = Event<
  "CLIENT->MAIN::write-data",
  | {
      action: "log-item";
      text: string;
    }
  | {
      action: "session";
      start: boolean;
      name?: string;
      header?: string;
    }
  | {
      action: "client-log-event";
      data: ClientLogEvent;
      close: boolean;
    }
>;

export type ClientLogEvent =
  | GeneralLogEvent
  | LoadZoneEvent
  | LevelUpEvent
  | GameVersionEvent
  | AltTabEvent
  | NpcEvent
  | PlayerDeathEvent
  | PassiveTreeEvent
  | PermanentBonusEvent
  | SkillPointEvent
  | MapNavEvent
  | AfkEvent;

type BaseLogEvent = {
  ts: number;
  ms: number;
};

export type GeneralLogEvent = BaseLogEvent & {
  type: "log" | "game-start" | "login";
};

export type LoadZoneEvent = BaseLogEvent & {
  type: "load-zone";
  zone: string;
  areaLevel: number;
  seed: number;
};

export type LevelUpEvent = BaseLogEvent & {
  type: "level-up";
  charName: string;
  charClass: string;
  level: number;
};

export type GameVersionEvent = BaseLogEvent & {
  type: "game-version";
  version: string;
};

export type AltTabEvent = BaseLogEvent & {
  type: "alt-tab";
  gameFocused: boolean;
};

export type NpcEvent = BaseLogEvent & {
  type: "npc";
  npcName: string;
  message: string;
};

export type PlayerDeathEvent = BaseLogEvent & {
  type: "player-death";
  charName: string;
};

export type PassiveTreeEvent = BaseLogEvent & {
  type: "passive-tree";
  allocate: boolean;
  nodeId: string;
  nodeName: string;
};

export type PermanentBonusEvent = BaseLogEvent & {
  type: "permanent-bonus";
  permanentBonus: string;
  charName: string;
};

export type SkillPointEvent = BaseLogEvent & {
  type: "skill-point";
  points: number;
  pointType:
    | "passive"
    | "weapon-set"
    | "atlas"
    // all atlas sub trees
    | "map-boss"
    | "arbiter-boss"
    | "abyss"
    | "ritual"
    | "delirium"
    | "expedition"
    | "breach";
};

export type MapNavEvent = BaseLogEvent & {
  type: "map-nav";
  mapName: string;
};

export type AfkEvent = BaseLogEvent & {
  type: "afk";
  isAfk: boolean;
};

interface Event<TName extends string, TPayload = undefined> {
  name: TName;
  payload: TPayload;
}
