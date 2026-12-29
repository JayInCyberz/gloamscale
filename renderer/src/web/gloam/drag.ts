// Moving a window of the overlay by its title bar
export interface Size {
  width: number;
  height: number;
}

/**
 * The new top left corner in % of the screen. The window stays on the screen
 * sideways, and enough of it stays above the bottom edge to grab it again.
 */
export function dragged(
  from: { left: number; top: number },
  dx: number,
  dy: number,
  size: Size,
  screen: Size,
  keep = 160,
) {
  const fit = (n: number, max: number) => Math.max(0, Math.min(n, max));
  const x = fit(from.left + dx, screen.width - size.width);
  const y = fit(from.top + dy, screen.height - Math.min(size.height, keep));
  return { x: (100 * x) / screen.width, y: (100 * y) / screen.height };
}

/** Call it on pointerdown. A press without moving stays a click. */
export function startDrag(
  e: PointerEvent,
  box: HTMLElement,
  moved: (at: { x: number; y: number }) => void,
  done: () => void = () => {},
  keep?: number,
) {
  if (e.button !== 0) return;
  const rect = box.getBoundingClientRect();
  let moving = false;
  const move = (now: PointerEvent) => {
    const dx = now.clientX - e.clientX;
    const dy = now.clientY - e.clientY;
    if (!moving && Math.hypot(dx, dy) < 5) return;
    moving = true;
    moved(
      dragged(
        rect,
        dx,
        dy,
        rect,
        { width: window.innerWidth, height: window.innerHeight },
        keep,
      ),
    );
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    if (!moving) return;
    // letting go over a button must not press it
    const stop = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", stop, true));
    done();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
