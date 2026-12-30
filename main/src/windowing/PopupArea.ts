import { Rectangle, screen } from "electron";
import { uIOhook, UiohookMouseEvent } from "uiohook-napi";
import type { GameWindow } from "./GameWindow";
import type { OverlayWindow } from "./OverlayWindow";
import type { WidgetAreaTracker } from "./WidgetAreaTracker";
import type { ServerEvents } from "../server";

/**
 * A popup the player didn't ask for must not catch the mouse in a fight. Clicks
 * go to the game, unless Ctrl is held over it.
 */
export class PopupArea {
  private area: Rectangle | null = null;
  /** the overlay has the mouse because of this popup, not because of its menu */
  private mine = false;
  /** being dragged: the cursor may run ahead of it */
  private held = false;

  constructor(
    server: ServerEvents,
    private overlay: OverlayWindow,
    private poeWindow: GameWindow,
    private cards: WidgetAreaTracker,
  ) {
    uIOhook.on("mousedown", (e) => {
      if (this.area && contains(this.area, e)) this.held = true;
    });
    uIOhook.on("mouseup", () => {
      // its new place arrives a moment after the button is let go
      setTimeout(() => (this.held = false), 150);
    });
    server.onEventAnyClient("OVERLAY->MAIN::popup-area", ({ area }) => {
      uIOhook.removeListener("mousemove", this.moved);
      this.area = area && onScreen(area);
      if (this.area) uIOhook.addListener("mousemove", this.moved);
      else this.mine = false;
    });
  }

  private readonly moved = (e: UiohookMouseEvent) => {
    const inside = this.area && contains(this.area, e);
    if (!this.overlay.isInteractable) {
      this.mine = false;
      if (!inside || !e.ctrlKey || !this.poeWindow.isActive) return;
      this.cards.removeListeners();
      this.mine = true;
      this.overlay.assertOverlayActive();
    } else if (this.mine && !inside && !this.held) {
      this.mine = false;
      this.overlay.assertGameActive();
    }
  };
}

function onScreen(area: Rectangle): Rectangle {
  const whole = {
    x: Math.round(area.x),
    y: Math.round(area.y),
    width: Math.round(area.width),
    height: Math.round(area.height),
  };
  if (process.platform === "win32") return screen.dipToScreenRect(null, whole);
  if (process.platform === "darwin") return whole;
  const d = screen.getDisplayNearestPoint(whole);
  return {
    x: (whole.x - d.bounds.x + d.nativeOrigin.x) * d.scaleFactor,
    y: (whole.y - d.bounds.y + d.nativeOrigin.y) * d.scaleFactor,
    width: whole.width * d.scaleFactor,
    height: whole.height * d.scaleFactor,
  };
}

const contains = (r: Rectangle, p: { x: number; y: number }) =>
  p.x > r.x && p.x < r.x + r.width && p.y > r.y && p.y < r.y + r.height;
