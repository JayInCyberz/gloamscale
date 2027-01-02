// Where the game's inventory has the pieces you wear. Measured on Jay's own 4K
// screenshots: the panel sits at the right edge and is sized by the height of
// the screen, so one set of places fits every resolution.

/** Where the cursor was when a piece was copied */
export interface Place {
  /** on your character, in the grid below, or anywhere else */
  where: "worn" | "bag" | "else";
  hand?: "main" | "off";
  /** 1 or 2, when the tabs above the weapon said so */
  set?: 1 | 2;
  ring?: "Left ring" | "Right ring";
}
interface Box {
  /** counted from the right edge, on a screen 2160 high */
  from: number;
  to: number;
  y0: number;
  y1: number;
}
const inside = (b: Box, r: number, y: number) =>
  r >= b.from && r < b.to && y >= b.y0 && y < b.y1;

const WORN: Box = { from: 15, to: 1310, y0: 195, y1: 1160 };
const BAG: Box = { from: 0, to: 1330, y0: 1160, y1: 1720 };
const HANDS: Array<[Box, "main" | "off", boolean]> = [
  [{ from: 958, to: 1188, y0: 232, y1: 678 }, "main", false],
  [{ from: 132, to: 364, y0: 232, y1: 678 }, "off", false],
  // the weapons you don't hold, small beside them
  [{ from: 1188, to: 1310, y0: 232, y1: 470 }, "main", true],
  [{ from: 15, to: 132, y0: 232, y1: 470 }, "off", true],
];
const RINGS: Array<[Box, "Left ring" | "Right ring"]> = [
  [{ from: 800, to: 935, y0: 545, y1: 678 }, "Left ring"],
  [{ from: 385, to: 522, y0: 545, y1: 678 }, "Right ring"],
];
/** The tabs "I" and "II" above each hand */
const TABS = { main: [1124, 1060], off: [298, 234] } as const;
const TAB = { wide: 46, y0: 208, y1: 238 };

/** `at`: the cursor in the game window, 0 to 1. `shape`: its width by its height */
export function placeAt(
  at: { x: number; y: number } | null,
  shape: number,
): Place & { other?: boolean } {
  if (!at) return { where: "else" };
  const r = (1 - at.x) * shape * 2160;
  const y = at.y * 2160;
  if (inside(BAG, r, y)) return { where: "bag" };
  if (!inside(WORN, r, y)) return { where: "else" };
  const hand = HANDS.find(([b]) => inside(b, r, y));
  if (hand) return { where: "worn", hand: hand[1], other: hand[2] };
  const ring = RINGS.find(([b]) => inside(b, r, y))?.[1];
  return { where: "worn", ...(ring && { ring }) };
}

/** Which weapon set the inventory shows: its tab is lit, the other one dim.
 * undefined where that can't be told. Any order of colours will do. */
export function setShown(
  img: { width: number; height: number; data: Uint8Array | Uint8ClampedArray },
  hand: "main" | "off",
): 1 | 2 | undefined {
  const k = img.height / 2160;
  const light = (from: number) => {
    const x0 = Math.round(img.width - from * k);
    const y1 = Math.round(TAB.y1 * k);
    let sum = 0;
    let n = 0;
    for (let y = Math.round(TAB.y0 * k); y < y1; y++)
      for (let x = Math.max(0, x0); x < x0 + TAB.wide * k; x++) {
        const o = (y * img.width + x) * 4;
        sum += Math.max(img.data[o], img.data[o + 1], img.data[o + 2]);
        n++;
      }
    return n ? sum / n : 0;
  };
  const [one, two] = TABS[hand].map(light);
  if (Math.max(one, two) < 30) return undefined;
  if (one > two * 1.2) return 1;
  if (two > one * 1.2) return 2;
  return undefined;
}
