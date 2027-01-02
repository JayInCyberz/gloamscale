import { WebSocketServer, type WebSocket } from "ws";
import { type AddressInfo } from "net";
import { createServer, IncomingMessage, ServerResponse } from "http";
import { isOwn } from "./guard";
import { EventEmitter } from "events";
import * as fs from "fs";
import * as path from "path";
import { app } from "electron";
import type { PanelCommand, PanelMessage } from "../../ipc/panel";
import { IpcEvent, IpcEventPayload, HostState } from "../../ipc/types";
import { ConfigStore } from "./host-files/ConfigStore";
import { addFileUploadRoutes } from "./host-files/file-uploads";
import type { AppUpdater } from "./AppUpdater";
import type { Logger } from "./RemoteLogger";

export const server = createServer();
{
  // before any other listener sees the request
  const emit = server.emit.bind(server) as (...args: unknown[]) => boolean;
  // the dev server passes requests on under its own address
  const dev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const anyHost = process.argv.some((arg) => arg.startsWith("--listen"));
  server.emit = (name: string, ...args: unknown[]) => {
    if (dev || (name !== "request" && name !== "upgrade"))
      return emit(name, ...args);
    const req = args[0] as IncomingMessage;
    const upgrade = name === "upgrade";
    if (!isOwn(req, req.socket.localPort!, { upgrade, anyHost })) {
      if (upgrade) req.destroy();
      else (args[1] as ServerResponse).writeHead(403).end();
      return true;
    }
    if (!upgrade) {
      const res = args[1] as ServerResponse;
      res.setHeader("x-frame-options", "DENY");
      res.setHeader("cross-origin-resource-policy", "same-origin");
    }
    return emit(name, ...args);
  };
}
const websocketServer = new WebSocketServer({ noServer: true });
let lastActiveClient: WebSocket;
let overlayClient: WebSocket | undefined;

addFileUploadRoutes(server);

if (!process.env.VITE_DEV_SERVER_URL) {
  server.addListener("request", (req, res) => {
    if (
      req.url?.startsWith("/config") ||
      req.url?.startsWith("/uploads") ||
      req.url?.startsWith("/proxy") ||
      req.url?.startsWith("/status") ||
      req.url?.startsWith("/update") ||
      req.url?.startsWith("/history") ||
      req.url?.startsWith("/sales") ||
      req.url?.startsWith("/loot-filter") ||
      req.url?.startsWith("/read-sheet") ||
      req.url === "/damage" ||
      req.url === "/copied-code" ||
      req.url === "/phone"
    )
      return;

    const asked = new URL(req.url!, "http://localhost").pathname;
    const filePath = asked === "/" ? "/index.html" : decodeURIComponent(asked);
    switch (path.extname(filePath)) {
      case ".html":
        res.setHeader("content-type", "text/html");
        break;
      case ".js":
        res.setHeader("content-type", "text/javascript");
        break;
      case ".json":
        res.setHeader("content-type", "application/json");
        break;
      case ".css":
        res.setHeader("content-type", "text/css");
        break;
      case ".svg":
        res.setHeader("content-type", "image/svg+xml");
        break;
    }

    const file = path.join(__dirname, filePath);
    if (!file.startsWith(__dirname + path.sep)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    fs.createReadStream(file)
      .on("error", () => {
        res.statusCode = 404;
        res.end();
      })
      .pipe(res);
  });
}

const evBus = new EventEmitter();

export function onEventAnyClient<Name extends IpcEvent["name"]>(
  name: Name,
  cb: (payload: IpcEventPayload<Name>) => void,
) {
  evBus.on(name, cb);
}

export function sendEventTo(
  target: "last-active" | "overlay" | "any" | "broadcast",
  event: IpcEvent,
) {
  const msg = JSON.stringify(event);
  if (target === "broadcast") {
    for (const client of websocketServer.clients) {
      client.send(msg);
    }
  } else if (target === "overlay" && overlayClient?.readyState === 1) {
    // a hotkey pressed in game always answers in the overlay, even when the
    // same page is also open in a browser
    overlayClient.send(msg);
  } else {
    lastActiveClient?.send(msg);
  }
}

export const hasOverlay = () => overlayClient?.readyState === 1;

/** a page of ours is open in a browser, in front or not */
export const hasBrowserPage = () => pages > 0 || panelSocket.browsers > 0;
let pages = 0;

export interface ServerEvents {
  onEventAnyClient: typeof onEventAnyClient;
  sendEventTo: typeof sendEventTo;
}
export const eventPipe = {
  onEventAnyClient,
  sendEventTo,
};

/** The price window has its own channel, so it is never taken for the overlay */
const panelServer = new WebSocketServer({ noServer: true });
export const panelSocket = {
  onOpen: () => {},
  /** a browser tab that shows prices was opened or closed */
  onBrowsers: () => {},
  browsers: 0,
  onMessage: (_: PanelCommand) => {},
  send(msg: PanelMessage) {
    const text = JSON.stringify(msg);
    for (const client of panelServer.clients) {
      if (client.readyState === 1) client.send(text);
    }
  },
};
panelServer.on("connection", (ws, req) => {
  if (req.url!.endsWith("?browser")) {
    panelSocket.browsers += 1;
    panelSocket.onBrowsers();
    ws.on("close", () => {
      panelSocket.browsers -= 1;
      panelSocket.onBrowsers();
    });
  }
  ws.on("message", (bytes) => {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    panelSocket.onMessage(JSON.parse(bytes.toString("utf-8")) as PanelCommand);
  });
  panelSocket.onOpen();
});

server.on("upgrade", (req, socket, head) => {
  if (req.url?.split("?")[0] === "/panel-events") {
    panelServer.handleUpgrade(req, socket, head, (ws) => {
      panelServer.emit("connection", ws, req);
    });
    return;
  }
  if (req.url !== "/events") {
    return req.destroy();
  }
  websocketServer.handleUpgrade(req, socket, head, (ws) => {
    websocketServer.emit("connection", ws, req);
  });
});

export async function startServer(
  appUpdater: AppUpdater,
  logger: Logger,
): Promise<number> {
  const configStore = new ConfigStore(eventPipe, logger);

  websocketServer.on("connection", (socket, req) => {
    lastActiveClient = socket;
    if (req.headers["user-agent"]?.includes("Electron")) {
      overlayClient = socket;
    } else {
      pages += 1;
      socket.on("close", () => {
        pages -= 1;
      });
    }
    socket.on("message", (bytes) => {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      const event = JSON.parse(bytes.toString("utf-8")) as IpcEvent;
      if (event.name === "CLIENT->MAIN::used-recently") {
        lastActiveClient = socket;
      }
      evBus.emit(event.name, event.payload);
    });
    socket.on("close", () => {
      const clients = websocketServer.clients;
      if (clients.size === 1) {
        lastActiveClient = clients.values().next().value!;
        evBus.emit("CLIENT->MAIN::used-recently", { isOverlay: true });
      }
    });
    sendEventTo("last-active", {
      name: "MAIN->CLIENT::log-entry",
      payload: { message: logger.history },
    });
  });

  server.addListener("request", async (req, res) => {
    if (req.url === "/config") {
      res.setHeader("content-type", "application/json");
      const resBody: HostState = {
        version: app.getVersion(),
        updater: appUpdater.info,
        contents: await configStore.load(),
      };
      res.end(JSON.stringify(resBody));
    }
  });

  // always the same, so a browser tab or bookmark still works after a restart
  let port = process.env.VITE_DEV_SERVER_URL ? 8584 : 47817;
  let host = "127.0.0.1";
  // --listen=[host][:port]
  const listenOpt = process.argv.find((arg) => arg.startsWith("--listen"));
  if (listenOpt) {
    const [hostArg, portArg] = listenOpt.split("=")[1].split(":");
    if (hostArg) host = hostArg;
    if (portArg) port = parseInt(portArg, 10);
  }

  const listen = async (port: number) =>
    await new Promise<number>((resolve, reject) => {
      server.once("error", reject);
      server.listen({ port, host }, () => {
        server.removeListener("error", reject);
        resolve((server.address() as AddressInfo).port);
      });
    });
  for (let tries = 0; ; tries += 1) {
    try {
      return await listen(port);
    } catch (e) {
      const { code } = e as NodeJS.ErrnoException;
      if (listenOpt || (code !== "EADDRINUSE" && code !== "EACCES")) throw e;
      // right after an update the old version may still be closing
      if (code === "EADDRINUSE" && tries < 8) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        continue;
      }
      logger.write(`warn [server] port ${port} is taken, using another one`);
      return await listen(0);
    }
  }
}
