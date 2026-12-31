import type { IncomingMessage, Server } from "http";
import os from "node:os";
import { app, clipboard, screen, shell } from "electron";
import type { Health } from "../../ipc/health";
import { scrub } from "../../ipc/scrub";
import type { Logger } from "./RemoteLogger";
import { type GameLogWatcher, recentLog } from "./host-files/GameLogWatcher";
import { mapLines } from "./host-files/zone-lines";
import type { TradeLimit } from "./trade-limit";
import type { StartWindow } from "./StartWindow";
import type { GameWindow } from "./windowing/GameWindow";
import { hasOverlay, sendEventTo } from "./server";

/** What the start window shows: where the hotkey -> copy -> read chain stands. */
export const status = {
  game: "waiting" as "waiting" | "attached" | "no-access",
  gameFocusedOnce: false,
  copyKey: "",
  overlayKey: "",
  failedKeys: [] as string[],
  presses: 0,
  lastCopy: null as Health["lastCopy"],
  price: null as Health["price"],
  screen: null as Health["screen"],
  sheet: null as Health["sheet"],
  priced: null as Health["priced"],
};

/** Whether a picture has nothing on it: some games hand out black when they
 * own the whole screen */
export function isBlank(data: Uint8Array): boolean {
  const step = Math.max(4, Math.floor(data.length / 4 / 5000) * 4);
  for (let i = 0; i < data.length; i += step) {
    if (data[i] > 14 || data[i + 1] > 14 || data[i + 2] > 14) return false;
  }
  return true;
}

/** Base or item name from the copied text, for the status line only. */
export function itemTitle(text: string): string {
  const head = text.split("--------")[0].trim().split(/\r?\n/);
  return head.slice(2).join(", ") || head[head.length - 1] || "item";
}

export function addStatusRoutes(
  server: Server,
  logger: Logger,
  start: StartWindow,
  game: GameWindow,
  gameLog: GameLogWatcher,
  limit: TradeLimit,
) {
  const own = [os.hostname()];
  try {
    own.push(os.userInfo().username);
  } catch {}

  const health = (): Health => {
    const { width, height } = game.bounds;
    return {
      ...status,
      version: app.getVersion(),
      os: `${process.platform} ${process.getSystemVersion()}`,
      size:
        status.game === "attached" && width && height
          ? { width, height }
          : null,
      screens: screen.getAllDisplays().map((d) => ({
        width: Math.round(d.size.width * d.scaleFactor),
        height: Math.round(d.size.height * d.scaleFactor),
        scale: d.scaleFactor,
      })),
      trade: limit.health,
      log: gameLog.state,
      overlay: hasOverlay(),
      // the last lines, from the start of one
      lines: scrub(logger.history, own)
        .slice(-6000)
        .replace(/^[^\n]*\n(?=[^]{5000})/, ""),
    };
  };
  /** errors of the pages, a few are enough */
  let problems = 0;
  let shown = "";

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
      } else if (req.url === "/status/health") {
        shell.openExternal(`http://localhost:${req.socket.localPort}/#health`);
      } else if (req.url === "/status/quit") app.quit();
      else if (req.url === "/status/report") {
        // exactly what you were shown
        clipboard.writeText(shown || plainReport(health()));
      } else if (req.url === "/status/sample") {
        // a made-up whisper, to see the popup without a buyer
        sendEventTo("overlay", {
          name: "MAIN->CLIENT::widget-action",
          payload: { target: "trade:sample" },
        });
      } else if (
        req.url === "/status/priced" ||
        req.url === "/status/problem"
      ) {
        readSmall(req, (text) => {
          if (req.url === "/status/problem") {
            if (++problems <= 20) logger.write(`error [page] ${text}`);
            return;
          }
          const { names, priced } = JSON.parse(text) as Record<string, number>;
          status.priced = {
            at: Date.now(),
            names: Number(names) || 0,
            priced: Number(priced) || 0,
          };
        });
      }
      res.end();
      return;
    }
    res.setHeader("content-type", "application/json");
    if (req.url === "/status/log") {
      res.end(JSON.stringify(recentLog));
      return;
    }
    if (req.url.startsWith("/status/maps?")) {
      const since = new URL(req.url, "http://localhost").searchParams.get(
        "since",
      );
      const file = gameLog.actualPath;
      if (!file || !/^\d{4}\/\d\d\/\d\d$/.test(since ?? "")) {
        res.statusCode = 404;
        res.end();
        return;
      }
      mapLines(file, since!).then(
        (lines) => res.end(JSON.stringify(lines)),
        () => {
          res.statusCode = 500;
          res.end();
        },
      );
      return;
    }
    if (req.url === "/status/health") {
      res.end(JSON.stringify(health()));
      return;
    }
    if (req.url === "/status/report") {
      shown = plainReport(health());
      res.end(JSON.stringify({ text: shown }));
      return;
    }
    res.end(JSON.stringify({ ...status, version: app.getVersion() }));
  });
}

function readSmall(req: IncomingMessage, done: (text: string) => void) {
  let text = "";
  req.on("data", (chunk: Buffer) => {
    if (text.length < 4000) text += chunk.toString("utf8");
  });
  req.on("end", () => {
    try {
      done(text.slice(0, 2000));
    } catch {}
  });
}

/** For when not even the check-up page opens */
function plainReport({ lines, ...facts }: Health): string {
  return `Gloamscale ${facts.version} on ${facts.os}\n${JSON.stringify(facts, null, 1)}\n\n${lines}`;
}
