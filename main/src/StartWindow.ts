import fs from "fs";
import path from "path";
import { BrowserWindow, app, screen, shell } from "electron";
import { placeWindow, type Rect } from "./windowing/place";

/**
 * An ordinary window that says the app is running and what it is waiting for.
 * The overlay itself is invisible until the game is found, so without this a
 * problem looks like "nothing happens".
 */
export class StartWindow {
  /** only while you see it: closed, it gives its memory back */
  private window?: BrowserWindow;
  private port = 0;
  private file = path.join(app.getPath("userData"), "start-window.json");

  private open() {
    const window = new BrowserWindow({
      width: 500,
      height: 640,
      show: false,
      title: "Gloamscale",
      autoHideMenuBar: true,
      maximizable: false,
      fullscreenable: false,
      backgroundColor: "#0d0b13",
      webPreferences: { spellcheck: false },
      icon: path.join(__dirname, process.env.STATIC!, "icon.png"),
    });
    this.window = window;
    window.on("moved", () => this.remember());
    window.on("close", () => this.remember());
    window.on("closed", () => {
      if (this.window === window) this.window = undefined;
    });
    window.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: "deny" };
    });
    this.restore(window);
    window.once("ready-to-show", () => this.show());
    window.loadURL(`http://localhost:${this.port}/start.html`);
  }

  private remember() {
    if (!this.window) return;
    fs.writeFile(this.file, JSON.stringify(this.window.getBounds()), () => {});
  }

  /** where you left it, if that screen is still there */
  private restore(window: BrowserWindow) {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, "utf8")) as Rect;
      const main = screen.getPrimaryDisplay().workArea;
      const at = placeWindow(
        saved,
        screen.getAllDisplays().map((d) => d.workArea),
        main,
      );
      if (at.x === saved.x && at.y === saved.y) window.setBounds(at);
    } catch {}
  }

  load(port: number) {
    this.port = port;
    this.open();
  }

  show() {
    // asked for before the page's address is known: it opens by itself then
    if (!this.window) {
      if (this.port) this.open();
      return;
    }
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  hide() {
    this.window?.close();
  }
}
