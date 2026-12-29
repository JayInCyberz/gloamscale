import type { Server } from "http";
import { app, clipboard, shell } from "electron";
import type { Logger } from "./RemoteLogger";
import { recentLog } from "./host-files/GameLogWatcher";
import type { StartWindow } from "./StartWindow";

/** What the start window shows: where the hotkey -> copy -> read chain stands. */
export const status = {
  game: "waiting" as "waiting" | "attached" | "no-access",
  gameFocusedOnce: false,
  copyKey: "",
  overlayKey: "",
  failedKeys: [] as string[],
  presses: 0,
  lastCopy: null as null | { ok: boolean; name?: string; at: number },
};

/** Base or item name from the copied text, for the status line only. */
export function itemTitle(text: string): string {
  const head = text.split("--------")[0].trim().split(/\r?\n/);
  return head.slice(2).join(", ") || head[head.length - 1] || "item";
}

export function addStatusRoutes(
  server: Server,
  logger: Logger,
  start: StartWindow,
) {
  server.addListener("request", (req, res) => {
    if (!req.url?.startsWith("/status")) return;
    if (req.method === "POST") {
      // a page on another site can't set this header without a CORS preflight
      if (req.headers["x-gloamscale"] !== "1") {
        res.statusCode = 403;
        res.end();
        return;
      }
      if (req.url === "/status/hide") start.hide();
      else if (req.url === "/status/browser") {
        shell.openExternal(`http://localhost:${req.socket.localPort}/`);
      } else if (req.url === "/status/quit") app.quit();
      else if (req.url === "/status/report") {
        clipboard.writeText(
          `Gloamscale ${app.getVersion()} on ${process.platform} ${process.getSystemVersion()}\n` +
            `${JSON.stringify(status, null, 1)}\n${logger.history.slice(-6000)}`,
        );
      }
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    if (req.url === "/status/log") {
      res.end(JSON.stringify(recentLog));
      return;
    }
    res.end(JSON.stringify({ ...status, version: app.getVersion() }));
  });
}
