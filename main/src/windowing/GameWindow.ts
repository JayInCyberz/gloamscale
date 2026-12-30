import { desktopCapturer, screen, type BrowserWindow } from "electron";
import { EventEmitter } from "events";
import { OverlayController, AttachEvent } from "electron-overlay-window";

export interface GameWindow {
  on: (event: "active-change", listener: (isActive: boolean) => void) => this;
}
export class GameWindow extends EventEmitter {
  private _isActive = false;
  private _isTracking = false;

  get bounds() {
    return OverlayController.targetBounds;
  }

  get isActive() {
    return this._isActive;
  }

  set isActive(active: boolean) {
    if (this.isActive !== active) {
      this._isActive = active;
      this.emit("active-change", this._isActive);
    }
  }

  get uiSidebarWidth() {
    // sidebar is 370px at 800x600
    const ratio = 370 / 600;
    return Math.round(this.bounds.height * ratio);
  }

  attach(window: BrowserWindow | undefined, title: string) {
    if (!this._isTracking) {
      OverlayController.events.on("focus", () => {
        this.isActive = true;
      });
      OverlayController.events.on("blur", () => {
        this.isActive = false;
      });
      OverlayController.attachByTitle(window, title, {
        hasTitleBarOnMac: true,
      });
      this._isTracking = true;
    }
  }

  onAttach(cb: (hasAccess: boolean | undefined) => void) {
    OverlayController.events.on("attach", (e: AttachEvent) => {
      cb(e.hasAccess);
    });
  }

  screenshot() {
    return OverlayController.screenshot();
  }

  /** The cursor inside the game window, 0 to 1, or null when it is elsewhere */
  cursor() {
    const dip = screen.getCursorScreenPoint();
    // the window's own numbers are in real pixels
    const p = process.platform === "win32" ? screen.dipToScreenPoint(dip) : dip;
    const { x, y, width, height } = this.bounds;
    const at = { x: (p.x - x) / width, y: (p.y - y) / height };
    return at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1 ? at : null;
  }

  /** What the game window shows right now, as BGRA */
  async picture() {
    if (process.platform === "win32") {
      const { width, height } = this.bounds;
      return { width, height, data: new Uint8Array(this.screenshot()) };
    }
    const display = screen.getDisplayMatching(this.bounds);
    const [source] = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: display.size,
    });
    const image = source.thumbnail;
    return { ...image.getSize(), data: new Uint8Array(image.toBitmap()) };
  }
}
