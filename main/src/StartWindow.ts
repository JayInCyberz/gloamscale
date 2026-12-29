import path from "path";
import { BrowserWindow, app, shell } from "electron";

/**
 * An ordinary window that says the app is running and what it is waiting for.
 * The overlay itself is invisible until the game is found, so without this a
 * problem looks like "nothing happens".
 */
export class StartWindow {
  private window: BrowserWindow;
  private quitting = false;

  constructor() {
    this.window = new BrowserWindow({
      width: 500,
      height: 640,
      show: false,
      title: "Gloamscale",
      autoHideMenuBar: true,
      maximizable: false,
      fullscreenable: false,
      backgroundColor: "#0c1518",
      webPreferences: { spellcheck: false },
      icon: path.join(__dirname, process.env.STATIC!, "icon.png"),
    });
    app.on("before-quit", () => {
      this.quitting = true;
    });
    this.window.on("close", (e) => {
      if (this.quitting) return;
      e.preventDefault();
      this.window.hide();
    });
    this.window.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: "deny" };
    });
  }

  load(port: number) {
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
