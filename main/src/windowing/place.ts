export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How much of the title bar must be on a screen for the window to be usable */
const GRIP = { width: 120, height: 24 };

/**
 * The saved place if its title bar can still be reached, otherwise a place on
 * another screen than the game's, or at the right edge when there is only one.
 */
export function placeWindow(
  saved: Rect | null,
  screens: Rect[],
  game: Rect,
  size = { width: 380, height: 700 },
): Rect {
  if (saved) {
    const home = screens.find((s) => {
      const w =
        Math.min(saved.x + saved.width, s.x + s.width) - Math.max(saved.x, s.x);
      return (
        w >= GRIP.width &&
        saved.y >= s.y - 8 &&
        saved.y + GRIP.height <= s.y + s.height
      );
    });
    if (home) {
      return {
        ...saved,
        width: Math.min(saved.width, home.width),
        height: Math.min(saved.height, home.height),
      };
    }
  }
  const want = saved ?? size;
  const other = screens.find((s) => s.x !== game.x || s.y !== game.y);
  const s = other ?? game;
  const width = Math.min(want.width, s.width);
  const height = Math.min(want.height, s.height - 80);
  return {
    x: other ? s.x + 40 : s.x + s.width - width - 20,
    y: s.y + 40,
    width,
    height,
  };
}
