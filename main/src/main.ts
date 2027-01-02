"use strict";

import path from "node:path";
import { app, dialog, shell, systemPreferences } from "electron";
import { uIOhook } from "uiohook-napi";
import os from "node:os";
import { startServer, eventPipe, hasBrowserPage, server } from "./server";
import { Logger } from "./RemoteLogger";
import { GameWindow } from "./windowing/GameWindow";
import { OverlayWindow } from "./windowing/OverlayWindow";
import { GameConfig } from "./host-files/GameConfig";
import { Shortcuts } from "./shortcuts/Shortcuts";
import { AppUpdater, finishUpdate } from "./AppUpdater";
import { AppTray } from "./AppTray";
import { OverlayVisibility } from "./windowing/OverlayVisibility";
import { GameLogWatcher } from "./host-files/GameLogWatcher";
import { HttpProxy } from "./proxy";
import { PanelWindow } from "./windowing/PanelWindow";
import { addHistoryRoutes } from "./host-files/PriceHistory";
import { addLootFilterRoutes } from "./host-files/LootFilter";
import { addCopiedRoute } from "./copied-route";
import { addSheetRoute } from "./sheet-route";
import { addDamageRoute, DamageEngine } from "./pob/engine-main";
import { OcrWorker } from "./vision/link-main";
import { PhoneServer } from "./phone/PhoneServer";
import { addPhoneRoute } from "./phone/route";
import { StartWindow } from "./StartWindow";
import { addStatusRoutes, status } from "./status";

// Own folder, so it never shares settings or the single-instance lock with
// Exiled Exchange 2 or an older Gloamscale.
app.setPath("userData", path.join(app.getPath("appData"), "gloamscale-v1"));

// a new version that is only here to move itself into place
const finishing = process.argv.some((a) => a.startsWith("--finish-update="));
if (!finishing && !app.requestSingleInstanceLock()) {
  app.exit();
}
let startWindow: StartWindow | undefined;
app.on("second-instance", () => startWindow?.show());
// closing the start window must not quit the overlay
app.on("window-all-closed", () => {});

if (process.platform !== "darwin") {
  app.disableHardwareAcceleration();
}
app.enableSandbox();
let tray: AppTray;

(async () => {
  if (await finishUpdate()) return;
  if (process.platform === "darwin") {
    async function ensureAccessibilityPermission(): Promise<boolean> {
      if (systemPreferences.isTrustedAccessibilityClient(false)) return true;

      // Trigger the system prompt
      systemPreferences.isTrustedAccessibilityClient(true);

      const maxWaitTime = 15000; // 15 seconds
      const startTime = Date.now();

      return await new Promise((resolve) => {
        const interval = setInterval(() => {
          if (systemPreferences.isTrustedAccessibilityClient(false)) {
            clearInterval(interval);
            resolve(true);
          }

          // Stop waiting if time runs out
          if (Date.now() - startTime > maxWaitTime) {
            clearInterval(interval);
            resolve(false);
          }
        }, 1000);
      });
    }
    const hasPermission = await ensureAccessibilityPermission();
    if (!hasPermission) {
      console.warn("Accessibility permission not granted, exiting");
      app.quit();
      return;
    }
    console.log("Accessibility permission granted, starting app");
  }

  app.on("ready", async () => {
    tray = new AppTray(eventPipe);
    const logger = new Logger(eventPipe);
    const gameConfig = new GameConfig(eventPipe, logger);
    const poeWindow = new GameWindow();
    const appUpdater = new AppUpdater(eventPipe, logger);
    appUpdater.addRoutes(server);
    const { limit } = new HttpProxy(server, logger, (payload) =>
      eventPipe.sendEventTo("broadcast", {
        name: "MAIN->CLIENT::trade-news",
        payload,
      }),
    );
    addDamageRoute(server, new DamageEngine(), (text) => logger.write(text));
    const gameLogWatcher = new GameLogWatcher(eventPipe, logger);

    startWindow = new StartWindow();
    addStatusRoutes(
      server,
      logger,
      startWindow,
      poeWindow,
      gameLogWatcher,
      limit,
    );
    addHistoryRoutes(server, eventPipe);
    addLootFilterRoutes(server);
    addCopiedRoute(server);
    const phone = new PhoneServer({
      pages: __dirname,
      file: path.join(app.getPath("userData"), "phone.json"),
      port: 47818,
      log: (text) => logger.write(text),
    });
    addPhoneRoute(server, phone);
    tray.onOpen = () => startWindow!.show();
    process.addListener("uncaughtException", (err) => {
      logger.write(`error [uncaughtException] ${err.message}, ${err.stack}`);
    });
    process.addListener("unhandledRejection", (reason) => {
      logger.write(`error [unhandledRejection] ${(reason as Error).stack}`);
    });

    setTimeout(
      async () => {
        try {
          const overlay = new OverlayWindow(eventPipe, logger, poeWindow);
          const panel = new PanelWindow(eventPipe, logger, poeWindow, phone);
          tray.onPanel = () => panel.open();
          // eslint-disable-next-line no-new
          new OverlayVisibility(eventPipe, overlay, gameConfig);
          const ocrWorker = new OcrWorker();
          addSheetRoute(server, ocrWorker);
          const shortcuts = await Shortcuts.create(
            logger,
            overlay,
            poeWindow,
            gameConfig,
            eventPipe,
            ocrWorker,
          );
          // the item sheet's page, once per start. A page left open from last
          // time comes back by itself first. Never over a game being played.
          let pageAsked = false;
          const openPage = () => {
            if (pageAsked) return;
            pageAsked = true;
            setTimeout(() => {
              if (hasBrowserPage() || poeWindow.isActive) return;
              shell.openExternal(`http://localhost:${tray.serverPort}/`);
            }, 6000);
          };
          eventPipe.onEventAnyClient(
            "CLIENT->MAIN::update-host-config",
            (cfg) => {
              if (cfg.openPage) openPage();
              overlay.updateOpts(
                cfg.overlayKey,
                cfg.windowTitle,
                cfg.hideOverlayOnBlur,
              );
              shortcuts.updateActions(
                cfg.shortcuts,
                cfg.logKeys,
                cfg.restoreClipboard,
                cfg.check,
              );
              shortcuts.updateDelay(cfg.initialDelay);
              gameLogWatcher.restart(cfg.clientLog ?? "", cfg.readClientLog);
              gameConfig.readConfig(cfg.gameConfig ?? "");
              status.copyKey =
                cfg.shortcuts.find((s) => s.action.type === "copy-item")
                  ?.shortcut ?? "";
              status.overlayKey = cfg.overlayKey;
              tray.overlayKey = cfg.overlayKey;
            },
          );
          uIOhook.start();
          console.log("uIOhook started");
          const port = await startServer(appUpdater, logger);
          // TODO: move up (currently crashes)
          logger.write(
            `info ${os.type()} ${os.release} / v${app.getVersion()}`,
          );
          overlay.loadAppPage(port);
          tray.serverPort = port;
          startWindow!.load(port);
          panel.start(port);
          phone.start();
        } catch (err) {
          logger.write(`error [startup] ${(err as Error).stack}`);
          dialog.showErrorBox(
            "Gloamscale could not start",
            `${(err as Error).stack}\n\nSend this text back so it can be fixed.`,
          );
        }
      },
      // fixes(linux): window is black instead of transparent
      process.platform === "linux" ? 1000 : 0,
    );
  });
})();
