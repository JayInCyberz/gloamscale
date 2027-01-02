import { screen, globalShortcut, clipboard as systemClipboard } from "electron";
import { uIOhook, UiohookKey } from "uiohook-napi";
import {
  isModKey,
  KeyToElectron,
  mergeTwoHotkeys,
} from "../../../ipc/KeyToCode";
import { isBlank, itemTitle, status } from "../status";
import { WidgetAreaTracker } from "../windowing/WidgetAreaTracker";
import { PopupArea } from "../windowing/PopupArea";
import { typeInChat } from "./chat";
import { HostClipboard } from "./HostClipboard";
import { OcrWorker } from "../vision/link-main";
import { tooltipLines } from "../vision/read-screen";
import { placeAt, setShown } from "../../../ipc/doll";
import type {
  CheckMode,
  IpcEventPayload,
  ShortcutAction,
} from "../../../ipc/types";
import type { Logger } from "../RemoteLogger";
import type { OverlayWindow } from "../windowing/OverlayWindow";
import type { GameWindow } from "../windowing/GameWindow";
import type { GameConfig } from "../host-files/GameConfig";
import type { ServerEvents } from "../server";

type UiohookKeyT = keyof typeof UiohookKey;
const UiohookToName = Object.fromEntries(
  Object.entries(UiohookKey).map(([k, v]) => [v, k]),
);

/** Check mode switches itself off after this long without a check */
const CHECK_IDLE = 60_000;

export class Shortcuts {
  private actions: ShortcutAction[] = [];
  private logKeys = false;
  private warnedKeys = new Set<string>();
  private areaTracker: WidgetAreaTracker;
  private clipboard: HostClipboard;
  private check: CheckMode | null = null;
  private checkOn = false;
  private checkTimer?: ReturnType<typeof setTimeout>;
  private checkKeys: string[] = [];
  private misses = 0;
  private reading = false;
  /** counts presses of the key for what is yours: a newer one calls a long look off */
  private mineTurn = 0;
  /** the resistances on the character panel at the last press */
  private lastPanel = "";
  private lastCheck = { text: "", x: 0, y: 0 };

  static async create(
    logger: Logger,
    overlay: OverlayWindow,
    poeWindow: GameWindow,
    gameConfig: GameConfig,
    server: ServerEvents,
    ocrWorker: OcrWorker,
  ) {
    const shortcuts = new Shortcuts(
      logger,
      overlay,
      poeWindow,
      gameConfig,
      server,
      ocrWorker,
    );
    return shortcuts;
  }

  private constructor(
    private logger: Logger,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
    private gameConfig: GameConfig,
    private server: ServerEvents,
    private ocrWorker: OcrWorker,
  ) {
    this.areaTracker = new WidgetAreaTracker(server, overlay, poeWindow);
    this.clipboard = new HostClipboard(logger);
    // eslint-disable-next-line no-new
    new PopupArea(server, overlay, poeWindow, this.areaTracker);

    this.poeWindow.on("active-change", (isActive) => {
      if (!isActive) letGo();
      process.nextTick(() => {
        if (isActive === this.poeWindow.isActive) {
          if (isActive) {
            this.register();
          } else {
            this.unregister();
          }
        }
      });
    });

    this.server.onEventAnyClient("CLIENT->MAIN::user-action", (e) => {
      if (e.action === "stash-search") {
        this.copyForSearch(e.text);
        this.overlay.assertGameActive();
      } else if (e.action === "chat") {
        this.overlay.assertGameActive();
        // the game needs a moment to have the keyboard again
        setTimeout(() => this.chat(e.text), 60);
      }
    });

    uIOhook.on("mousedown", (e) => {
      if (
        !this.checkOn ||
        !this.check?.button ||
        e.button !== this.check.button ||
        !this.poeWindow.isActive ||
        this.areaTracker.contains(e)
      )
        return;
      this.checkItem("gloam-quick", "click");
    });
    uIOhook.on("keydown", (e) => {
      if (
        this.checkOn &&
        e.keycode === UiohookKey.Escape &&
        this.poeWindow.isActive
      ) {
        this.setCheck(false);
      }
    });

    uIOhook.on("keydown", (e) => {
      if (!this.logKeys) return;
      const pressed = eventToString(e);
      this.logger.write(`debug [Shortcuts] Keydown ${pressed}`);
    });
    uIOhook.on("keyup", (e) => {
      if (!this.logKeys) return;
      this.logger.write(
        `debug [Shortcuts] Keyup ${
          UiohookToName[e.keycode] || "not_supported_key"
        }`,
      );
    });
  }

  /** One key press or click, one item */
  private checkItem(target: string, by: "key" | "click") {
    if (this.clipboard.isPolling) return;
    this.copyItem({ target }, undefined, by);
  }

  private copyItem(
    action: { target: string; focusOverlay?: boolean },
    heldKeys: string[] | undefined,
    by?: "start" | "key" | "click",
  ) {
    const pressPosition = screen.getCursorScreenPoint();
    status.presses += 1;

    this.clipboard
      .readItemText()
      .then((clipboard) => {
        status.lastCopy = {
          ok: true,
          name: itemTitle(clipboard),
          at: Date.now(),
        };
        const last = this.lastCheck;
        const again =
          clipboard === last.text &&
          Math.hypot(pressPosition.x - last.x, pressPosition.y - last.y) < 30;
        this.lastCheck = { text: clipboard, ...pressPosition };
        if (by === "start" && this.checkOn && again) {
          this.setCheck(false);
          return;
        }
        if (by) this.setCheck(true);
        this.areaTracker.removeListeners();
        this.server.sendEventTo("overlay", {
          name: "MAIN->CLIENT::item-text",
          payload: {
            target: action.target,
            clipboard,
            position: pressPosition,
            focusOverlay: Boolean(action.focusOverlay),
          },
        });
        if (
          action.focusOverlay &&
          this.overlay.exists &&
          // switched to another program while the item was being read
          this.poeWindow.isActive
        ) {
          this.overlay.assertOverlayActive();
        }
      })
      .catch(() => {
        status.lastCopy = { ok: false, at: Date.now() };
        if (by === "start") {
          // nothing under the cursor: just switch it
          this.setCheck(!this.checkOn);
          return;
        }
        // clicks that hit no item mean the player moved on to something else
        if (by && this.checkOn && ++this.misses >= 3) this.setCheck(false);
        if (by !== "click") this.notify("copy-failed");
      });

    pressKeysToCopyItemText(heldKeys, this.gameConfig.showModsKey);
  }

  /** One press, one line in the chat, and only while the game is in front */
  private chat(text: string) {
    if (this.poeWindow.isActive) typeInChat(text, this.clipboard);
  }

  /** One press, one look at the screen */
  private async readScreen() {
    if (this.reading) return;
    this.reading = true;
    const tell = (payload: IpcEventPayload<"MAIN->CLIENT::screen-read">) =>
      this.server.sendEventTo("overlay", {
        name: "MAIN->CLIENT::screen-read",
        payload,
      });
    const at0 = Date.now();
    let blank = false;
    try {
      // the prices from the last press must not be in the picture
      const at = this.poeWindow.cursor();
      tell({ state: "looking" });
      await new Promise((done) => setTimeout(done, 90));
      const image = await this.poeWindow.picture();
      // the reader takes the picture with it
      blank = isBlank(image.data);
      const read = await this.ocrWorker.readScreen(image, at);
      status.screen = {
        at: Date.now(),
        ok: true,
        blank,
        kind: read.kind,
        found: read.labels.length,
        saw: read.kind === "hover" ? tooltipLines(read.labels) : [],
        ms: Date.now() - at0,
      };
      tell({ state: "done", ...read });
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      status.screen = { at: Date.now(), ok: false, blank, why };
      this.logger.write(`error [Screen] ${why}`);
      tell({ state: "failed", why });
    } finally {
      this.reading = false;
    }
  }

  /** The item under the cursor, or null when there is none */
  private copyMine(heldKeys: string[]): Promise<string | null> {
    const text = this.clipboard.readItemText().catch(() => null);
    pressKeysToCopyItemText(heldKeys, this.gameConfig.showModsKey);
    return text;
  }

  /**
   * The key for what is yours: on a piece you wear it takes that piece in, on
   * the character panel its numbers. One press, one copy or one look.
   */
  private async readMine(heldKeys: string[]) {
    if (this.reading) return;
    this.reading = true;
    const turn = ++this.mineTurn;
    const tell = (payload: IpcEventPayload<"MAIN->CLIENT::sheet-read">) =>
      this.server.sendEventTo("overlay", {
        name: "MAIN->CLIENT::sheet-read",
        payload,
      });
    const at0 = Date.now();
    let blank = false;
    try {
      const position = screen.getCursorScreenPoint();
      const at = this.poeWindow.cursor();
      const { width, height } = this.poeWindow.bounds;
      const { other, ...place } = placeAt(at, width / height);
      // at once, before the cursor moves on. The picture is taken after the
      // keys are pressed: the copy doesn't wait for it
      const copied = this.copyMine(heldKeys);
      const image = await this.poeWindow.picture();
      blank = isBlank(image.data);
      if (place.hand && !blank) {
        const shown = setShown(image, place.hand);
        if (shown) place.set = other ? (shown === 1 ? 2 : 1) : shown;
      }
      const takeIn = (clipboard: string) => {
        status.lastCopy = {
          ok: true,
          name: itemTitle(clipboard),
          at: Date.now(),
        };
        this.areaTracker.removeListeners();
        this.server.sendEventTo("overlay", {
          name: "MAIN->CLIENT::item-text",
          payload: {
            target: "gloam-quick",
            clipboard,
            position,
            focusOverlay: false,
            mine: place,
          },
        });
      };
      if (place.where === "worn") {
        const item = await copied;
        if (item) {
          takeIn(item);
          return;
        }
      }
      // the reader takes the picture with it, and a second look may follow
      const again = { ...image, data: image.data.slice() };
      let text = await this.ocrWorker.readSheet(image, true, "quick");
      if (!text.rows.length) {
        // no panel where it always is, so the cursor may be on a jewel, a gem
        // or something in your bag
        const item = await copied;
        if (item) {
          takeIn(item);
          return;
        }
        tell({ state: "looking" });
        // this takes seconds, and the next piece needn't wait for it
        this.reading = false;
        text = await this.ocrWorker.readSheet(again, true, "rest");
        if (turn !== this.mineTurn) return;
      } else {
        // the panel is open beside the inventory. Once its numbers are in, a
        // press on a gem, a jewel or something in your bag means that item
        const panel = text.rows.join("\n");
        const item = panel === this.lastPanel ? await copied : null;
        if (item) {
          takeIn(item);
          return;
        }
        this.lastPanel = panel;
      }
      status.sheet = {
        at: Date.now(),
        ok: true,
        blank,
        found: text.rows.length,
        // a panel's rows: resistances and nothing else
        saw: text.rows
          .filter((r) => /resist|^(fire|co|li|cha)/i.test(r))
          .slice(0, 8)
          .map((r) => r.slice(0, 80)),
        ms: Date.now() - at0,
      };
      tell({ state: "done", ...text });
    } catch (e) {
      if (turn !== this.mineTurn) return;
      const why = e instanceof Error ? e.message : String(e);
      status.sheet = { at: Date.now(), ok: false, blank, why };
      this.logger.write(`error [Sheet] ${why}`);
      tell({ state: "failed", why });
    } finally {
      if (turn === this.mineTurn) this.reading = false;
    }
  }

  private setCheck(on: boolean) {
    if (on && !this.check) return;
    clearTimeout(this.checkTimer);
    this.misses = 0;
    if (on) this.checkTimer = setTimeout(() => this.idle(), CHECK_IDLE);
    if (on === this.checkOn) return;
    this.checkOn = on;
    this.areaTracker.checkMode = on;
    if (on) {
      if (this.poeWindow.isActive) this.registerCheckKeys();
    } else {
      this.lastCheck = { text: "", x: 0, y: 0 };
      for (const key of this.checkKeys) globalShortcut.unregister(key);
      this.checkKeys = [];
      this.areaTracker.removeListeners();
      // a card in use stays, the player closes it
      if (!this.overlay.isInteractable) {
        this.server.sendEventTo("broadcast", {
          name: "MAIN->OVERLAY::hide-exclusive-widget",
          payload: undefined,
        });
      }
    }
    this.server.sendEventTo("overlay", {
      name: "MAIN->CLIENT::check-mode",
      payload: { on },
    });
  }

  private idle() {
    if (this.overlay.isInteractable) {
      this.checkTimer = setTimeout(() => this.idle(), CHECK_IDLE);
    } else {
      this.setCheck(false);
    }
  }

  /** The bare keys belong to the overlay only while the mode is on */
  private registerCheckKeys() {
    if (!this.check) return;
    const { fullKey, tagKey } = this.check;
    for (const [key, target] of [
      [fullKey, "price-check"],
      [tagKey, "gloam-quick"],
    ] as const) {
      if (!key || this.actions.some((a) => a.shortcut === key)) continue;
      const accelerator = shortcutToElectron(key);
      if (
        globalShortcut.register(accelerator, () => {
          uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "up");
          this.checkItem(target, "key");
        })
      ) {
        this.checkKeys.push(accelerator);
      }
    }
  }

  /** Only fills the clipboard. Opening the search box and pasting stay with the player. */
  private copyForSearch(text: string) {
    systemClipboard.writeText(text);
    this.notify("search-copied", text);
  }

  private notify(
    kind: "copy-failed" | "key-taken" | "search-copied",
    text = "",
  ) {
    this.server.sendEventTo("overlay", {
      name: "MAIN->CLIENT::notice",
      payload: { kind, text },
    });
  }

  updateDelay(delay: number) {
    this.clipboard.updateDelay(delay);
  }

  updateActions(
    actions: ShortcutAction[],
    logKeys: boolean,
    restoreClipboard: boolean,
    check: CheckMode | null,
  ) {
    this.check = check;
    if (!check) this.setCheck(false);
    this.logKeys = logKeys;
    this.clipboard.updateOptions(restoreClipboard);

    const allShortcuts = new Set([
      "Ctrl + C",
      "Ctrl + V",
      "Ctrl + A",
      "Ctrl + F",
      "Ctrl + Enter",
      "Home",
      "Delete",
      "Enter",
      "ArrowUp",
      "ArrowRight",
      "ArrowLeft",
    ]);

    for (const action of actions) {
      if (
        allShortcuts.has(action.shortcut) &&
        action.action.type !== "test-only"
      ) {
        this.logger.write(
          `error [Shortcuts] Hotkey "${action.shortcut}" reserved by the game will not be registered.`,
        );
      }
    }
    actions = actions.filter((action) => !allShortcuts.has(action.shortcut));

    const duplicates = new Set<string>();
    for (const action of actions) {
      if (allShortcuts.has(action.shortcut)) {
        this.logger.write(
          `error [Shortcuts] It is not possible to use the same hotkey "${action.shortcut}" for multiple actions.`,
        );
        duplicates.add(action.shortcut);
      } else {
        allShortcuts.add(action.shortcut);
      }
    }
    this.actions = actions.filter(
      (action) =>
        !duplicates.has(action.shortcut) ||
        action.action.type === "toggle-overlay",
    );
    // changed from the browser page while the game has the keyboard
    if (this.poeWindow.isActive) {
      this.unregister();
      this.register();
    }
  }

  private register() {
    status.gameFocusedOnce = true;
    status.failedKeys = [];
    for (const entry of this.actions) {
      const isOk = globalShortcut.register(
        shortcutToElectron(entry.shortcut),
        () => {
          if (this.logKeys) {
            this.logger.write(
              `debug [Shortcuts] Action type: ${entry.action.type}`,
            );
          }

          if (entry.keepModKeys) {
            const nonModKey = entry.shortcut
              .split(" + ")
              .filter((key) => !isModKey(key))[0];
            uIOhook.keyToggle(UiohookKey[nonModKey as UiohookKeyT], "up");
          } else {
            entry.shortcut
              .split(" + ")
              .reverse()
              .forEach((key) => {
                uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "up");
              });
          }

          if (entry.action.type === "toggle-overlay") {
            this.areaTracker.removeListeners();
            this.overlay.toggleActiveState();
          } else if (entry.action.type === "trigger-event") {
            this.server.sendEventTo("broadcast", {
              name: "MAIN->CLIENT::widget-action",
              payload: { target: entry.action.target },
            });
          } else if (entry.action.type === "stash-search") {
            this.copyForSearch(entry.action.text);
          } else if (entry.action.type === "copy-item") {
            this.copyItem(
              entry.action,
              entry.keepModKeys
                ? entry.shortcut.split(" + ").filter((key) => isModKey(key))
                : undefined,
              entry.shortcut === this.check?.start ? "start" : undefined,
            );
          } else if (entry.action.type === "chat") {
            this.chat(entry.action.text);
          } else if (entry.action.type === "read-screen") {
            this.readScreen();
          } else if (entry.action.type === "read-sheet") {
            this.readMine(
              entry.shortcut.split(" + ").filter((key) => isModKey(key)),
            );
          } else if (entry.action.type === "find") {
            this.areaTracker.removeListeners();
            this.setCheck(false);
            this.overlay.assertOverlayActive();
            this.server.sendEventTo("broadcast", {
              name: "MAIN->CLIENT::widget-action",
              payload: { target: "gloam-find" },
            });
          }
        },
      );

      if (!isOk) {
        status.failedKeys.push(entry.shortcut);
        if (!this.warnedKeys.has(entry.shortcut)) {
          this.warnedKeys.add(entry.shortcut);
          this.notify("key-taken", entry.shortcut);
        }
        this.logger.write(
          `error [Shortcuts] Failed to register a shortcut "${entry.shortcut}". It is already registered by another application.`,
        );
      }

      if (entry.action.type === "test-only") {
        globalShortcut.unregister(shortcutToElectron(entry.shortcut));
      }
    }
    if (this.checkOn) this.registerCheckKeys();
  }

  private unregister() {
    globalShortcut.unregisterAll();
    this.checkKeys = [];
  }
}

/** Keys this app holds down right now. Never more than a few milliseconds. */
let down: string[] = [];
function letGo() {
  for (const key of down.reverse()) {
    uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "up");
  }
  down = [];
}

function pressKeysToCopyItemText(
  pressedModKeys: string[] = [],
  showModsKey: string,
) {
  showModsKey = "Ctrl";

  let keys = mergeTwoHotkeys("Ctrl + C", showModsKey).split(" + ");
  keys = keys.filter((key) => key !== "C");
  if (process.platform !== "darwin") {
    // On non-Mac platforms, don't toggle keys that are already being pressed.
    //
    // For unknown reasons, we need to toggle pressed keys on Mac for advanced
    // mod descriptions to be copied. You can test this by setting the shortcut
    // to "Alt + any letter". They'll work with this line, but not if it's
    // commented out.
    keys = keys.filter((key) => !pressedModKeys.includes(key));
  }

  letGo();
  down = keys;
  for (const key of keys) {
    uIOhook.keyToggle(UiohookKey[key as UiohookKeyT], "down");
  }

  // finally press `C` to copy text
  uIOhook.keyTap(UiohookKey.C);

  // Timeout to enforce release of keys
  // Game was dropping the release inputs for some reason
  setTimeout(letGo, 10);
}

function eventToString(e: {
  keycode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}) {
  const { ctrlKey, shiftKey, altKey } = e;

  let code = UiohookToName[e.keycode];
  if (!code) return "not_supported_key";

  if (code === "Shift" || code === "Alt" || code === "Ctrl") return code;

  if (ctrlKey && shiftKey && altKey) code = `Ctrl + Shift + Alt + ${code}`;
  else if (shiftKey && altKey) code = `Shift + Alt + ${code}`;
  else if (ctrlKey && shiftKey) code = `Ctrl + Shift + ${code}`;
  else if (ctrlKey && altKey) code = `Ctrl + Alt + ${code}`;
  else if (altKey) code = `Alt + ${code}`;
  else if (ctrlKey) code = `Ctrl + ${code}`;
  else if (shiftKey) code = `Shift + ${code}`;

  return code;
}

function shortcutToElectron(shortcut: string) {
  return shortcut
    .split(" + ")
    .map((k) => KeyToElectron[k as keyof typeof KeyToElectron])
    .join("+");
}
