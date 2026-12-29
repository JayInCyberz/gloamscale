// Finds item labels on the ground. A label is a box of one colour with a line
// of text in it, so at its left edge a few columns are that colour from top to
// bottom. From there its top and bottom row show how far it goes. No names or
// fixed positions are used here.
import type { Rgb, RgbaImage } from "./picture";

export interface Label {
  /** inside the border, in picture pixels; x1 and y1 exclusive */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  back: Rgb;
  ink: Rgb;
}

/**
 * The game shows a little of the ground through a label. The strict pass finds
 * dark labels on dark ground, the loose one labels over bright ground.
 */
const PASSES = [5, 14, 24];
/** Colours further off than this from a label's own belong to its text */
const SAME = 16;
/** How much of a label may be neither its own colour nor its text's */
const MURKY = 0.2;

type Data = RgbaImage["data"];

const far = (d: Data, o: number, c: Rgb) =>
  Math.max(
    Math.abs(d[o] - c[0]),
    Math.abs(d[o + 1] - c[1]),
    Math.abs(d[o + 2] - c[2]),
  );
const at = (d: Data, o: number): Rgb => [d[o], d[o + 1], d[o + 2]];

export function findLabels(img: RgbaImage): Label[] {
  const { data, width, height } = img;
  const min = Math.max(12, Math.round(height * 0.013));
  const max = Math.round(height * 0.05);
  const found: Label[] = [];

  for (const same of PASSES) {
    for (let x = 1; x < width - min; x++) {
      let y = 0;
      while (y + min <= height) {
        const c = at(data, (y * width + x) * 4);
        let end = y + min - 1;
        while (end > y && far(data, (end * width + x) * 4, c) <= same) end--;
        if (end > y) {
          // the break nearest the far end: no run of another colour can start
          // before the colour changes
          let i = y + 1;
          while (i < end && far(data, (i * width + x) * 4, c) <= 2) i++;
          y = i;
          continue;
        }
        let y1 = y + min;
        while (y1 < height && far(data, (y1 * width + x) * 4, c) <= same) y1++;
        if (y1 - y <= max) {
          const l = follow(img, x, y, y1, c, same);
          if (l) found.push(l);
        }
        y = y1;
      }
    }
  }
  // every gap between two words starts one too: the widest is the label
  const kept: Label[] = [];
  for (const l of found.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))) {
    const known = kept.some(
      (k) => k.x0 < l.x1 && k.x1 > l.x0 && k.y0 < l.y1 && k.y1 > l.y0,
    );
    if (!known) kept.push(l);
  }
  return kept.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

/** The label whose left edge is the column at `x`, if there is one */
function follow(
  img: RgbaImage,
  x: number,
  y0: number,
  y1: number,
  c: Rgb,
  same: number,
): Label | null {
  const { data, width } = img;
  const tall = y1 - y0;
  const off = (x: number, y: number) =>
    far(data, (y * width + x) * 4, c) > same;
  /** a column that is the label's colour all the way */
  const clear = (x: number) => {
    for (let y = y0; y < y1; y++) if (off(x, y)) return false;
    return true;
  };
  // the edge: the column before it is something else, the next ones are not
  let before = 0;
  for (let y = y0; y < y1; y++) if (off(x - 1, y)) before++;
  if (before < tall * 0.5 || !clear(x + 1) || !clear(x + 2)) return null;

  // letters may stand on one of the two rows, a border or the ground is on both
  let x1 = x + 3;
  let odd = 0;
  while (x1 < width) {
    const top = off(x1, y0);
    const bottom = off(x1, y1 - 1);
    if (top && bottom) break;
    if (top || bottom) odd++;
    x1++;
  }
  const wide = x1 - x;
  // a name is far wider than it is tall
  if (wide < tall * 1.6 || wide > tall * 30 || odd > wide * 0.3) return null;
  if (!clear(x1 - 2) || !clear(x1 - 3)) return null;

  let text = 0;
  let plain = 0;
  let most = 0;
  for (let y = y0; y < y1; y++) {
    for (let i = x; i < x1; i++) {
      const d = far(data, (y * width + i) * 4, c);
      if (d <= SAME) plain++;
      else if (d > 60) text++;
      if (d > most) most = d;
    }
  }
  const all = wide * tall;
  // ground and pictures are full of shades between the two colours
  const murk = (all - plain - text) / all;
  if (most < 80 || text < all * 0.04 || text > all * 0.5 || murk > MURKY) {
    return null;
  }

  const sum = [0, 0, 0];
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let i = x; i < x1; i++) {
      const o = (y * width + i) * 4;
      if (far(data, o, c) < most * 0.8) continue;
      for (let k = 0; k < 3; k++) sum[k] += data[o + k];
      n++;
    }
  }
  const ink = sum.map((v) => Math.round(v / n)) as Rgb;
  return { x0: x, x1, y0, y1, back: c, ink };
}

/** The label as black text on white */
export function labelText(img: RgbaImage, l: Label): RgbaImage {
  const w = l.x1 - l.x0;
  const h = l.y1 - l.y0;
  const edge = Math.max(4, Math.round(h * 0.3));
  const width = w + edge * 2;
  const height = h + edge * 2;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const shade = (x: number, y: number) =>
    far(img.data, ((l.y0 + y) * img.width + l.x0 + x) * 4, l.back);
  let most = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) most = Math.max(most, shade(x, y));
  }
  const full = most * 0.85 - SAME;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = Math.min(1, Math.max(0, shade(x, y) - SAME) / full);
      const o = ((y + edge) * width + x + edge) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255 - t * 255;
    }
  }
  return { width, height, data };
}
