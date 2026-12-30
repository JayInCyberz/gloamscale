import path from "path";
import { status } from "../status";
import fs from "fs";
import { app, BrowserWindow, screen, shell } from "electron";
import { uIOhook } from "uiohook-napi";
import type {
  PanelCommand,
  PanelMessage,
  PanelState,
} from "../../../ipc/panel";
import type { Logger } from "../RemoteLogger";
import { panelSocket, type ServerEvents } from "../server";
import type { GameWindow } from "./GameWindow";
import type { PhoneServer } from "../phone/PhoneServer";
import { placeWindow, type Rect } from "./place";

const MIN = { width: 300, height: 260 };

/**
 * Prices in a window of their own, for a second screen. It never takes the
 * keyboard from the game, so it is moved and resized by hand here: Windows draws
 * its own dragging badly for windows that can't be activated.
 */
export class PanelWindow {
  private window?: BrowserWindow;
  private port = 0;
  private state?: PanelState;
  private moving?: ReturnType<typeof setInterval>;
  private saved: {
    bounds: Rect | null;
    open: boolean;
    opacity: number;
    onTop: boolean;
  } = { bounds: null, open: false, opacity: 1, onTop: true };
  private file = path.join(app.getPath("userData"), "price-window.json");

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private game: GameWindow,
    private phone: PhoneServer,
  ) {
    try {
      Object.assign(this.saved, JSON.parse(fs.readFileSync(this.file, "utf8")));
    } catch {}

    server.onEventAnyClient("CLIENT->MAIN::panel-state", (state) => {
      this.state = state;
      if (state.at) {
        status.price = {
          at: state.at,
          unreadable: state.unreadable,
          label: state.label,
          price: state.price,
          listings: state.rows.length,
          busy: state.busy,
          error: state.error,
        };
      }
      this.send({ type: "state", state });
      phone.show(state);
    });
    phone.onWatchers = () => this.tell();
    server.onEventAnyClient("CLIENT->MAIN::panel-open", ({ open }) => {
      if (open) this.open();
      else this.close();
    });
    // the overlay asks again when its page reloads
    server.onEventAnyClient("CLIENT->MAIN::update-host-config", () =>
      this.tell(),
    );
    panelSocket.onOpen = () => {
      if (this.state) this.send({ type: "state", state: this.state });
      this.sendLook();
    };
    panelSocket.onBrowsers = () => this.tell();
    panelSocket.onMessage = (cmd) => this.handle(cmd);
    uIOhook.on("mouseup", () => this.drop());
  }

  start(port: number) {
    this.port = port;
    // a screen was unplugged, came back, or changed its scale
    const refit = () => {
      if (this.window && !this.moving) this.window.setBounds(this.place());
    };
    screen.on("display-added", refit);
    screen.on("display-removed", refit);
    screen.on("display-metrics-changed", refit);
    if (this.saved.open) this.open();
  }

  open() {
    if (this.window) {
      this.window.showInactive();
      this.window.moveTop();
      return;
    }
    const bounds = this.place();
    const win = new BrowserWindow({
      ...bounds,
      show: false,
      frame: false,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      title: "Gloamscale prices",
      backgroundColor: "#0d0b13",
      icon: path.join(__dirname, process.env.STATIC!, "icon.png"),
      webPreferences: { spellcheck: false, backgroundThrottling: false },
    });
    this.window = win;
    win.once("ready-to-show", () => {
      // twice: the first call can land with the scale of the screen it came from
      win.setBounds(bounds);
      win.setBounds(bounds);
      win.setOpacity(this.saved.opacity);
      this.setOnTop();
      win.showInactive();
    });
    win.on("closed", () => {
      this.window = undefined;
      this.stopMoving();
      this.tell();
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: "deny" };
    });
    win.loadURL(`http://localhost:${this.port}/panel.html`);
    this.saved.open = true;
    this.save();
    this.tell();
  }

  private close() {
    this.saved.open = false;
    this.save();
    this.window?.destroy();
  }

  private handle(cmd: PanelCommand) {
    switch (cmd.type) {
      case "act":
        this.server.sendEventTo("overlay", {
          name: "MAIN->CLIENT::panel-act",
          payload: cmd.act,
        });
        break;
      case "drag":
      case "resize":
        this.move(cmd.type);
        break;
      case "drop":
        this.drop();
        break;
      case "close":
        this.close();
        break;
      case "opacity":
        this.saved.opacity = Math.min(1, Math.max(0.3, Number(cmd.value) || 1));
        this.window?.setOpacity(this.saved.opacity);
        this.save();
        break;
      case "on-top":
        this.saved.onTop = cmd.on;
        this.setOnTop();
        this.sendLook();
        this.save();
    }
  }

  private setOnTop() {
    this.window?.setAlwaysOnTop(this.saved.onTop, "screen-saver");
  }

  private move(kind: "drag" | "resize") {
    if (!this.window) return;
    this.stopMoving();
    const from = screen.getCursorScreenPoint();
    const start = this.window.getBounds();
    this.moving = setInterval(() => {
      const now = screen.getCursorScreenPoint();
      const dx = now.x - from.x;
      const dy = now.y - from.y;
      this.window?.setBounds(
        kind === "drag"
          ? { ...start, x: start.x + dx, y: start.y + dy }
          : {
              ...start,
              width: Math.max(MIN.width, start.width + dx),
              height: Math.max(MIN.height, start.height + dy),
            },
      );
    }, 16);
  }

  private stopMoving() {
    clearInterval(this.moving);
    this.moving = undefined;
  }

  private drop() {
    if (!this.moving || !this.window) return;
    this.stopMoving();
    // only a move by hand is remembered, not one forced by a missing screen
    this.saved.bounds = this.window.getBounds();
    this.window.setBounds(this.place());
    this.save();
  }

  private place(): Rect {
    const { bounds } = this.game;
    const game = bounds.width
      ? screen.getDisplayMatching(
          process.platform === "win32"
            ? screen.screenToDipRect(null, bounds)
            : bounds,
        )
      : screen.getPrimaryDisplay();
    return placeWindow(
      this.saved.bounds,
      screen.getAllDisplays().map((d) => d.workArea),
      game.workArea,
    );
  }

  /** the overlay needs to know whether anyone reads this window */
  private tell() {
    this.server.sendEventTo("overlay", {
      name: "MAIN->CLIENT::panel-open",
      payload: {
        open:
          this.window != null ||
          panelSocket.browsers > 0 ||
          this.phone.watchers > 0,
      },
    });
  }

  private sendLook() {
    const { opacity, onTop } = this.saved;
    this.send({ type: "window", opacity, onTop });
  }

  private send(msg: PanelMessage) {
    panelSocket.send(msg);
  }

  private save() {
    fs.writeFile(this.file, JSON.stringify(this.saved), (err) => {
      if (err) this.logger.write(`warn [PriceWindow] ${err.message}`);
    });
  }
}
