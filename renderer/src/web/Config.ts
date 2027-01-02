import { reactive as deepReactive, shallowRef, toRaw } from "vue";
import isDeepEqual from "fast-deep-equal";
import { Host } from "@/web/background/IPC";
import { HostConfig, ShortcutAction } from "@ipc/types";
import type * as widget from "./overlay/widgets";
import type { StashSearchWidget } from "./stash-search/widget";
import type { ItemCheckWidget } from "./item-check/widget";
import { registry as widgetRegistry } from "./overlay/widget-registry.js";
import { GloamConfig, defaultGloam } from "./gloam/config";
import { levelRes } from "./gloam/kit";
import { mergeChanges } from "./merge";

const _config = shallowRef<Config | null>(null);
let _lastSavedConfig: Config | null = null;
/** what the overlay and a browser tab agreed on last */
let _shared: Config | null = null;

export function AppConfig(): Config;
export function AppConfig<T extends widget.Widget>(type: string): T | undefined;
export function AppConfig(type?: string) {
  if (!type) {
    return _config.value!;
  } else {
    return _config.value!.widgets.find((w) => w.wmType === type);
  }
}

export function updateConfig(updates: Config) {
  _config.value = deepReactive(JSON.parse(JSON.stringify(updates)));
  document.documentElement.style.fontSize = `${_config.value!.fontSize}px`;
}

/** a save that had to wait for a window over the game to close */
let _owed = false;
export function saveOwed() {
  if (_owed) saveConfig();
}

/** `now`: also while a window over the game is open */
export function saveConfig(opts?: { isTemporary?: boolean; now?: boolean }) {
  let rawConfig = toRaw(_config.value!);
  if (Host.isBrowserTab) {
    saveFromBrowser(rawConfig);
    return;
  }
  if (
    rawConfig.widgets.some(
      (w) => w.wmZorder === "exclusive" && w.wmWants === "show",
    )
  ) {
    _owed = true;
    if (!opts?.now) return;
    // which window is open is no setting
    rawConfig = {
      ...rawConfig,
      widgets: rawConfig.widgets.map((w) =>
        w.wmZorder === "exclusive" ? { ...w, wmWants: "hide" } : w,
      ),
    };
  }
  _owed = false;

  if (!isDeepEqual(rawConfig, _lastSavedConfig)) {
    _lastSavedConfig = JSON.parse(JSON.stringify(rawConfig));
    _shared = _lastSavedConfig;
    Host.sendEvent({
      name: "CLIENT->MAIN::save-config",
      payload: {
        contents: JSON.stringify(rawConfig),
        isTemporary: opts?.isTemporary ?? false,
      },
    });
  }
}

/** Only what the page can change; which windows are open is the overlay's. */
function saveFromBrowser(config: Config) {
  if (!_shared) return;
  const contents: Config = {
    ..._shared,
    leagueId: config.leagueId,
    gloam: { ...config.gloam, tab: _shared.gloam.tab },
    // the characters' menu can switch it on there too
    readClientLog: config.readClientLog,
    // and the setup changes keys
    overlayKey: config.overlayKey,
    widgets: _shared.widgets.map((w) => {
      if (w.wmType !== "price-check") return w;
      const { hotkey, hotkeyHold } = config.widgets.find(
        (x) => x.wmType === w.wmType,
      ) as widget.PriceCheckWidget;
      return { ...w, hotkey, hotkeyHold };
    }),
  };
  const text = JSON.stringify(contents);
  if (isDeepEqual(JSON.parse(text), _shared)) return;
  _shared = JSON.parse(text);
  Host.sendEvent({
    name: "CLIENT->MAIN::save-config",
    payload: { contents: text, isTemporary: false },
  });
}

export function pushHostConfig() {
  Host.sendEvent({
    name: "CLIENT->MAIN::update-host-config",
    payload: getConfigForHost(),
  });
}

export async function initConfig() {
  Host.onEvent("MAIN->CLIENT::config-changed", (e) => {
    const incoming = JSON.parse(e.contents) as Config;
    const local = JSON.parse(JSON.stringify(_config.value)) as Config;
    const merged = mergeChanges(local, _shared, incoming, [
      "gloam",
      "ledger",
      "stash",
      "session",
      "board",
    ]);
    // the tab you look at is a matter of each window
    if (Host.isBrowserTab) merged.gloam.tab = local.gloam.tab;
    _lastSavedConfig = incoming;
    _shared = JSON.parse(e.contents);
    if (!isDeepEqual(merged, local)) updateConfig(merged);
  });

  const contents = await Host.getConfig();
  if (!contents) {
    updateConfig(defaultConfig());
    _shared = JSON.parse(JSON.stringify(_config.value));
    return;
  }

  let config: Config;
  try {
    config = JSON.parse(contents);
  } catch {
    updateConfig(defaultConfig());
    saveConfig({ isTemporary: true });
    return;

    // TODO
    // dialog.showErrorBox(
    //   'Exiled Exchange 2 - Incompatible configuration',
    //   // ----------------------
    //   'You are trying to use an older version of Exiled Exchange 2 with a newer incompatible configuration file.\n' +
    //   'You need to install the latest version to continue using it.'
    // )
  }

  const upgraded = readyConfig(config);
  updateConfig(upgraded);
  _shared = JSON.parse(JSON.stringify(upgraded));
}

/** Settings of any version, with everything a newer one added */
function readyConfig(config: Config): Config {
  const upgraded = upgradeConfig(config);
  if (upgraded.gloam) levelRes(upgraded.gloam);
  upgraded.gloam = {
    ...defaultGloam(),
    // who used it before the guided setup came needs none
    ...(upgraded.gloam && { setup: "done" }),
    ...upgraded.gloam,
  };
  // settings from an older version lack the widgets added since
  for (const { widget: spec } of widgetRegistry.widgets) {
    if (
      spec.instances === "single" &&
      !upgraded.widgets.some((w) => w.wmType === spec.type)
    ) {
      const added = spec.initInstance!();
      added.wmId = Math.max(0, ...upgraded.widgets.map((w) => w.wmId)) + 1;
      upgraded.widgets.push(added);
    }
  }
  return upgraded;
}

/** Takes over the settings of a backup, in every window */
export function replaceConfig(from: Config) {
  const next = readyConfig(JSON.parse(JSON.stringify(from)));
  updateConfig(next);
  _shared = JSON.parse(JSON.stringify(next));
  _lastSavedConfig = _shared;
  Host.sendEvent({
    name: "CLIENT->MAIN::save-config",
    payload: { contents: JSON.stringify(next), isTemporary: false },
  });
}

export function poeWebApi() {
  const { realm, preferredTradeSite, language } = AppConfig();
  if (preferredTradeSite === "www") {
    return "www.pathofexile.com";
  }
  switch (language) {
    case "en":
      return "www.pathofexile.com";
    case "ru":
      return "ru.pathofexile.com";
    case "cmn-Hant":
      return realm === "pc-garena" ? "pathofexile.tw" : "www.pathofexile.com";
    case "ko":
      return "poe.kakaogames.com";
    case "ja":
      return "jp.pathofexile.com";
    case "de":
      return "de.pathofexile.com";
    case "es":
      return "es.pathofexile.com";
    case "pt":
      return "br.pathofexile.com";
    case "fr":
      return "fr.pathofexile.com";
    case "th":
      return "th.pathofexile.com";
  }
}

export interface Config {
  configVersion: number;
  leagueId?: string;
  overlayKey: string;
  overlayBackground: string;
  overlayBackgroundClose: boolean;
  hideOverlayOnBlur: boolean;
  restoreClipboard: boolean;
  clientLog: string | null;
  gameConfig: string | null;
  windowTitle: string;
  logKeys: boolean;
  accountName: string;
  gloam: GloamConfig;
  language:
    "en" | "ru" | "cmn-Hant" | "ko" | "ja" | "de" | "es" | "pt" | "fr" | "th";
  preferredTradeSite: "default" | "www";
  realm: "pc-ggg" | "pc-garena";
  widgets: widget.Widget[];
  fontSize: number;
  showAttachNotification: boolean;
  overlayAlwaysClose: boolean;
  enableAlphas: boolean;
  alphas: Array<"beta-coe">;
  readClientLog: boolean; // default to false, opt-in only
}

const EXTRA_WIDGETS = new Set([
  "timer",
  "stash-search",
  "notepad",
  "experience-tracker",
]);

export const CONFIG_VERSION = 39;
export const defaultConfig = (): Config => ({
  configVersion: CONFIG_VERSION,
  overlayKey: "Shift + Space",
  overlayBackground: "rgba(6, 12, 14, 0.35)",
  overlayBackgroundClose: true,
  overlayAlwaysClose: false,
  hideOverlayOnBlur: false,
  restoreClipboard: false,
  showAttachNotification: true,
  clientLog: null,
  gameConfig: null,
  windowTitle: "Path of Exile 2",
  logKeys: false,
  accountName: "",
  gloam: defaultGloam(),
  language: "en",
  preferredTradeSite: "default",
  realm: "pc-ggg",
  fontSize: 16,
  widgets: widgetRegistry.widgets.reduce<widget.Widget[]>(
    (widgets, { widget }) => {
      const res: widget.Widget[] = [];
      if (widget.instances === "single") {
        res.push(widget.initInstance!());
      } else if (
        widget.instances === "multi" &&
        widget.defaultInstances != null
      ) {
        res.push(...widget.defaultInstances());
      }
      for (const config of res) {
        config.wmId = widgets.length + 1;
        // still available from the "+" button, but not on the bar by default
        if (EXTRA_WIDGETS.has(config.wmType)) config.wmFlags.push("menu::skip");
        widgets.push(config);
      }
      return widgets;
    },
    [],
  ),
  enableAlphas: false, // default to false, opt-in only
  alphas: [],
  readClientLog: false, // default to false, opt-in only
});

/** Widgets of Exiled Exchange 2 that went: for the first game, or the app has
 * its own page for them */
const GONE = new Set(["image-strip", "delve-grid", "library", "item-search"]);

const FIRST_GAME = new Set([
  "Monsters reflect #% of Physical Damage",
  "Monsters reflect #% of Elemental Damage",
  "Area contains two Unique Bosses",
]);

function upgradeConfig(old: Config): Config {
  // Gloamscale has had its own settings since version 37
  if (!(old.configVersion >= 37)) return defaultConfig();
  const config = old;
  if (config.configVersion < 38) {
    config.widgets = config.widgets.filter((w) => !GONE.has(w.wmType));
    // the other languages went from the download
    config.language = "en";
    config.realm = "pc-ggg";
    config.configVersion = 38;
  }
  if (config.configVersion < 39) {
    // came with the app, and are for the first game
    const check = config.widgets.find(
      (w) => w.wmType === "item-check",
    ) as ItemCheckWidget;
    if (check?.maps) {
      check.maps.selectedStats = check.maps.selectedStats.filter(
        (s) => !FIRST_GAME.has(s.matcher),
      );
    }
    config.configVersion = 39;
  }
  return config;
}

export function getConfigForHost(): HostConfig {
  const actions: ShortcutAction[] = [];

  const config = AppConfig();
  const priceCheck = AppConfig("price-check") as widget.PriceCheckWidget;
  // the price check key shows what you use most, the other key the other one
  const { glance } = config.gloam;
  if (priceCheck.hotkey) {
    actions.push({
      shortcut: `${priceCheck.hotkeyHold} + ${priceCheck.hotkey}`,
      action: {
        type: "copy-item",
        target: glance ? "gloam-quick" : "price-check",
        focusOverlay: false,
      },
      keepModKeys: true,
    });
  }
  if (priceCheck.hotkeyLocked) {
    actions.push({
      shortcut: priceCheck.hotkeyLocked,
      action: { type: "copy-item", target: "price-check", focusOverlay: true },
    });
  }
  actions.push({
    shortcut: config.overlayKey,
    action: { type: "toggle-overlay" },
  });
  const itemCheck = AppConfig("item-check") as ItemCheckWidget;
  if (itemCheck.wikiKey) {
    actions.push({
      shortcut: itemCheck.wikiKey,
      action: { type: "copy-item", target: "open-wiki" },
    });
  }
  if (itemCheck.craftOfExileKey) {
    actions.push({
      shortcut: itemCheck.craftOfExileKey,
      action: { type: "copy-item", target: "open-craft-of-exile" },
    });
  }
  if (itemCheck.filterBladeKey) {
    actions.push({
      shortcut: itemCheck.filterBladeKey,
      action: { type: "copy-item", target: "open-filterblade" },
    });
  }
  if (itemCheck.poedbKey) {
    actions.push({
      shortcut: itemCheck.poedbKey,
      action: { type: "copy-item", target: "open-poedb" },
    });
  }
  if (itemCheck.stashSearchKey) {
    actions.push({
      shortcut: itemCheck.stashSearchKey,
      action: { type: "copy-item", target: "search-similar" },
    });
  }
  if (itemCheck.samePricedKey) {
    actions.push({
      shortcut: itemCheck.samePricedKey,
      action: { type: "copy-item", target: "search-same-priced" },
    });
  }
  if (itemCheck.hotkey) {
    actions.push({
      shortcut: itemCheck.hotkey,
      action: { type: "copy-item", target: "item-check", focusOverlay: true },
    });
  }
  for (const widget of config.widgets) {
    if (widget.wmType === "stash-search") {
      const stashSearch = widget as StashSearchWidget;
      if (!stashSearch.enableHotkeys) continue;

      for (const entry of stashSearch.entries) {
        if (entry.hotkey) {
          actions.push({
            shortcut: entry.hotkey,
            action: { type: "stash-search", text: entry.text },
          });
        }
      }
    } else if (widget.wmType === "timer") {
      const stopwatch = widget as widget.StopwatchWidget;
      if (stopwatch.toggleKey) {
        actions.push({
          shortcut: stopwatch.toggleKey,
          keepModKeys: true,
          action: {
            type: "trigger-event",
            target: `stopwatch-start-stop:${widget.wmId}`,
          },
        });
      }
      if (stopwatch.resetKey) {
        actions.push({
          shortcut: stopwatch.resetKey,
          keepModKeys: true,
          action: {
            type: "trigger-event",
            target: `stopwatch-reset:${widget.wmId}`,
          },
        });
      }
    }
  }

  // a key used twice is dropped for both, so an existing one wins
  // the browser has the details, so only the old layout has a second key
  const quickKey = glance ? null : config.gloam.quickKey;
  if (quickKey && !actions.some((a) => a.shortcut === quickKey)) {
    actions.push({
      shortcut: quickKey,
      action: {
        type: "copy-item",
        target: "gloam-quick",
        focusOverlay: false,
      },
      keepModKeys: true,
    });
  }

  const screenKey = config.gloam.screenKey;
  if (screenKey && !actions.some((a) => a.shortcut === screenKey)) {
    actions.push({
      shortcut: screenKey,
      action: { type: "read-screen" },
      keepModKeys: true,
    });
  }

  const sheetKey = config.gloam.sheetKey;
  if (sheetKey && !actions.some((a) => a.shortcut === sheetKey)) {
    actions.push({
      shortcut: sheetKey,
      action: { type: "read-sheet" },
      keepModKeys: true,
    });
  }

  const findKey = config.gloam.findKey;
  if (findKey && !actions.some((a) => a.shortcut === findKey)) {
    actions.push({ shortcut: findKey, action: { type: "find" } });
  }

  const { trade, reloadKey } = config.gloam;
  const tradeKeys: Array<[string | null, ShortcutAction["action"]]> = [
    [trade.hideoutKey, { type: "chat", text: "/hideout" }],
    [reloadKey, { type: "chat", text: "/reloaditemfilter" }],
    ...(
      [
        [trade.inviteKey, "invite"],
        [trade.tradeKey, "trade"],
        [trade.thanksKey, "thanks"],
        [trade.waitKey, "wait"],
        [trade.dismissKey, "dismiss"],
      ] as const
    ).map(([key, what]): [string | null, ShortcutAction["action"]] => [
      key,
      { type: "trigger-event", target: `trade:${what}` },
    ]),
  ];
  for (const [shortcut, action] of tradeKeys) {
    if (shortcut && !actions.some((a) => a.shortcut === shortcut)) {
      actions.push({ shortcut, action });
    }
  }

  // Check mode: Ctrl + = starts it, then the same keys work without Ctrl.
  // Letters and digits stay with the game, which moves and drinks flasks on them.
  const bare = (shortcut: string | null) => {
    const key = shortcut?.split(" + ").at(-1) ?? "";
    return !key ||
      /^([A-Z0-9]|Digit.*|Key.|Space|Tab|Escape|Enter|Arrow.*)$/.test(key)
      ? null
      : key;
  };

  return {
    check:
      config.gloam.checkMode && priceCheck.hotkey
        ? {
            start: `${priceCheck.hotkeyHold} + ${priceCheck.hotkey}`,
            fullKey: glance ? null : bare(priceCheck.hotkey),
            tagKey: bare(glance ? priceCheck.hotkey : quickKey),
            button: config.gloam.checkButton,
          }
        : null,
    shortcuts: actions,
    restoreClipboard: config.restoreClipboard,
    clientLog: config.clientLog,
    gameConfig: config.gameConfig,
    overlayKey: config.overlayKey,
    logKeys: config.logKeys,
    windowTitle: config.windowTitle,
    language: config.language,
    readClientLog: config.readClientLog,
    initialDelay: priceCheck.initialDelay,
    hideOverlayOnBlur: config.hideOverlayOnBlur,
    openPage: glance && config.gloam.openPage,
  };
}
