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
  private window: BrowserWindow;
  private quitting = false;
  private file = path.join(app.getPath("userData"), "start-window.json");

  constructor() {
    this.window = new BrowserWindow({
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
    app.on("before-quit", () => {
      this.quitting = true;
    });
    this.window.on("moved", () => this.remember());
    this.window.on("close", (e) => {
      this.remember();
      if (this.quitting) return;
      e.preventDefault();
      this.window.hide();
    });
    this.window.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: "deny" };
    });
  }

  private remember() {
    fs.writeFile(this.file, JSON.stringify(this.window.getBounds()), () => {});
  }

  /** where you left it, if that screen is still there */
  private restore() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, "utf8")) as Rect;
      const main = screen.getPrimaryDisplay().workArea;
      const at = placeWindow(
        saved,
        screen.getAllDisplays().map((d) => d.workArea),
        main,
      );
      if (at.x === saved.x && at.y === saved.y) this.window.setBounds(at);
    } catch {}
  }

  load(port: number) {
    this.restore();
    this.window.once("ready-to-show", () => this.show());
    this.window.loadURL(`http://localhost:${port}/start.html`);
  }

  show() {
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  hide() {
    this.window.hide();
  }
}
