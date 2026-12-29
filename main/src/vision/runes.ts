// Reads which runes a Remnant recipe uses, from the small tiles at the left of
// its row. The way of comparing strokes and its limits follow poe2pricer by
// saxe78 (MIT licence, https://github.com/saxe78/poe2pricer).
import type { RgbaImage } from "./picture";
import type { Row } from "./remnant-rows";
import { RUNE_SHAPES } from "./rune-shapes";

export interface Rune {
  name: string;
  /** gold frame: later Remnants in the same expedition get this rune's effect */
  passed: boolean;
}

/** All sizes below are for a window 1440 pixels high */
const FULL = 1440;
/** From one row to the next, and a row from side to side */
const ROWS = 63;
const WIDE = 656;
const FIRST = 28;
const PITCH = 54;
const TILE = 50;
const FRAME = 4;
/** The part compared: inside the frame, and a little more for a shifted tile */
const VIEW = 48;
const EDGE = 4;
const SIZES = [38, 41, 44];
const MOST = 9;

const KNOWN = 0.4;
const LEAD = 0.05;

interface Shape {
  size: number;
  /** strokes, moved to average 0 and scaled to length 1 */
  v: Float32Array;
}

let shapes: Array<{ name: string; at: Shape[] }> | undefined;

function allShapes() {
  shapes ??= Object.entries(RUNE_SHAPES).map(([name, hex]) => {
    const src = Float32Array.from(hex, (c) => parseInt(c, 16) / 15);
    return {
      name,
      at: SIZES.map((size) => ({ size, v: unit(shrink(src, 50, size)) })),
    };
  });
  return shapes;
}

/** Averages the pixels each new one covers */
function shrink(src: Float32Array, from: number, to: number) {
  const out = new Float32Array(to * to);
  const k = from / to;
  for (let y = 0; y < to; y++) {
    for (let x = 0; x < to; x++) {
      let sum = 0;
      let n = 0;
      for (let j = y * k; j < (y + 1) * k - 1e-6; j = Math.floor(j) + 1) {
        const hj = Math.min(Math.floor(j) + 1, (y + 1) * k) - j;
        for (let i = x * k; i < (x + 1) * k - 1e-6; i = Math.floor(i) + 1) {
          const w = hj * (Math.min(Math.floor(i) + 1, (x + 1) * k) - i);
          sum += src[Math.floor(j) * from + Math.floor(i)] * w;
          n += w;
        }
      }
      out[y * to + x] = sum / n;
    }
  }
  return out;
}

function unit(v: Float32Array) {
  let mean = 0;
  for (const x of v) mean += x;
  mean /= v.length;
  let len = 0;
  for (let i = 0; i < v.length; i++) {
    v[i] -= mean;
    len += v[i] * v[i];
  }
  len = Math.sqrt(len) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= len;
  return v;
}

/** Colours around a point, brought to 1440 scale */
function view(img: RgbaImage, cx: number, cy: number, size: number, k: number) {
  const out = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const sy = cy + (y + 0.5 - size / 2) * k - 0.5;
    const y0 = Math.min(img.height - 2, Math.max(0, Math.floor(sy)));
    const ty = Math.min(1, Math.max(0, sy - y0));
    for (let x = 0; x < size; x++) {
      const sx = cx + (x + 0.5 - size / 2) * k - 0.5;
      const x0 = Math.min(img.width - 2, Math.max(0, Math.floor(sx)));
      const tx = Math.min(1, Math.max(0, sx - x0));
      const a = (y0 * img.width + x0) * 4;
      const b = a + img.width * 4;
      for (let c = 0; c < 3; c++) {
        out[(y * size + x) * 3 + c] =
          (img.data[a + c] * (1 - tx) + img.data[a + 4 + c] * tx) * (1 - ty) +
          (img.data[b + c] * (1 - tx) + img.data[b + 4 + c] * tx) * ty;
      }
    }
  }
  return out;
}

const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];

/** How far each pixel is from the parchment, in colour or in strength of it */
function strokes(rgb: Float32Array): Float32Array {
  const n = rgb.length / 3;
  const ground = [0, 1, 2].map((c) =>
    median(Array.from({ length: n }, (_, i) => rgb[i * 3 + c])),
  );
  const sat = (r: number, g: number, b: number) => {
    const max = Math.max(r, g, b);
    return max ? ((max - Math.min(r, g, b)) / max) * 255 : 0;
  };
  const pale = median(
    Array.from({ length: n }, (_, i) =>
      sat(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]),
    ),
  );
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    out[i] = Math.max(
      Math.abs(r - ground[0]) +
        Math.abs(g - ground[1]) +
        Math.abs(b - ground[2]),
      3 * (sat(r, g, b) - pale),
    );
  }
  return out;
}

/** How alike a shape is to the strokes with its corner at x, y: -1 to 1 */
function alike(ink: Float32Array, w: number, x: number, y: number, s: Shape) {
  let sum = 0;
  let sq = 0;
  let hit = 0;
  for (let j = 0; j < s.size; j++) {
    const row = (y + j) * w + x;
    for (let i = 0; i < s.size; i++) {
      const v = ink[row + i];
      sum += v;
      sq += v * v;
      hit += v * s.v[j * s.size + i];
    }
  }
  const spread = sq - (sum * sum) / (s.size * s.size);
  return spread > 0 ? hit / Math.sqrt(spread) : 0;
}

interface Match {
  name: string;
  score: number;
  lead: number;
  dx: number;
  dy: number;
}

/** The nearest rune, tried up to `reach` pixels off the middle */
function nearest(ink: Float32Array, w: number, reach: number): Match {
  const at = (s: Shape, x: number, y: number) => {
    const mid = (w - s.size) >> 1;
    const ok = Math.min(x, y) + mid >= 0 && Math.max(x, y) + mid + s.size <= w;
    return ok ? alike(ink, w, mid + x, mid + y, s) : -1;
  };
  // a quick look at all of them, then a close one at the likeliest
  const likely = allShapes()
    .map((shape) => {
      let v = -1;
      for (const y of [-2, 0, 2]) {
        for (const x of [-2, 0, 2]) v = Math.max(v, at(shape.at[1], x, y));
      }
      return { shape, v };
    })
    .sort((a, b) => b.v - a.v)
    .slice(0, 5);
  const found = likely.map(({ shape }) => {
    const best: Match = { name: shape.name, score: -1, lead: 0, dx: 0, dy: 0 };
    for (const s of shape.at) {
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const score = at(s, dx, dy);
          if (score > best.score) Object.assign(best, { score, dx, dy });
        }
      }
    }
    return best;
  });
  found.sort((a, b) => b.score - a.score);
  return { ...found[0], lead: found[0].score - found[1].score };
}

const sure = (m: Match) => m.score >= KNOWN && m.lead >= LEAD;

/** Share of a tile's frame that is gold */
function gold(rgb: Float32Array) {
  let n = 0;
  let hit = 0;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const edge = Math.min(x, y, TILE - 1 - x, TILE - 1 - y);
      if (edge >= FRAME) continue;
      n++;
      const [r, g, b] = [0, 1, 2].map((c) => rgb[(y * TILE + x) * 3 + c]);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max < 150 || r !== max || max === min) continue;
      const hue = (60 * (g - b)) / (max - min);
      if (hue >= 24 && hue <= 56 && (max - min) / max >= 0.49) hit++;
    }
  }
  return hit / n;
}

export interface RowRunes {
  /** left to right */
  runes: Rune[];
  /** where the last tile ends when the name stands beside it, else 0 */
  end: number;
}

export function readRunes(img: RgbaImage, rows: Row[]): RowRunes[] {
  const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0;
  // the game draws the list in step with the window's height, but a picture
  // may be cut or the interface scaled, and then the rows tell
  let k = img.height / FULL;
  const steps = rows.slice(1).map((r, i) => r.y1 - rows[i].y1);
  const low = Math.min(...steps);
  const even = steps.filter((h) => h < low * 1.1);
  const step = even.reduce((sum, h) => sum + h, 0) / (even.length || 1);
  if (step && Math.abs(step / ROWS / k - 1) > 0.05) k = step / ROWS;
  // the tiles hide where a plate starts, so count from its right end
  const left = mid(rows.map((r) => r.x1)) - WIDE * k;
  let start = left + FIRST * k;
  return rows.map((row) => {
    let cx = start;
    let cy = row.y0 + 26 * k;
    // the first tile says exactly where the row's tiles stand
    let best: Match | undefined;
    for (const dy of [0, -5, 5]) {
      for (const dx of [0, -5, 5, 9]) {
        const m = look(img, cx + dx * k, cy + dy * k, k);
        if (best && m.score <= best.score) continue;
        best = { ...m, dx: m.dx + dx, dy: m.dy + dy };
      }
      if (best && sure(best)) break;
    }
    if (best && sure(best)) {
      cx += best.dx * k;
      cy += best.dy * k;
      start = cx;
    }
    const runes: Rune[] = [];
    let end = 0;
    let missed = 0;
    for (let i = 0; i < MOST && missed < 2; i++) {
      const x = cx + i * PITCH * k;
      const m = look(img, x, cy, k);
      // a tile can hold an item instead of a rune
      if (!sure(m)) {
        missed++;
        continue;
      }
      missed = 0;
      end = x + (TILE / 2 + FRAME) * k;
      const passed = gold(view(img, x, cy, TILE, k)) >= 0.14;
      runes.push({ name: m.name, passed });
    }
    return { runes, end: cy + (TILE / 2) * k > row.textY0 ? end : 0 };
  });
}

function look(img: RgbaImage, x: number, y: number, k: number) {
  const ink = strokes(view(img, x, y, VIEW, k));
  // the frame is no part of the rune
  for (let i = 0; i < ink.length; i++) {
    const [a, b] = [i % VIEW, Math.floor(i / VIEW)];
    if (Math.min(a, b, VIEW - 1 - a, VIEW - 1 - b) < EDGE) ink[i] = 0;
  }
  return nearest(ink, VIEW, 3);
}
