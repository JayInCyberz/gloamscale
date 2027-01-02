// The words on the open character panel. Which of them matter is worked out
// where they are used. No fixed positions: the panel's text is found by its words.
import type { SheetText, SheetWord } from "../../../ipc/types";
import { crop, type Ink, ocrPrep, resize, type RgbaImage } from "./picture";
import type { ReadLine, ReadPage } from "./tess";

/** Light text on a dark panel */
const INK = { channel: "max", lo: 50, hi: 210 } as const;
/** The same on a red, green or blue bar: only white is high in every colour */
const WHITE = { channel: "min", lo: 60, hi: 200 } as const;
/** A screen of this height has letters big enough to read */
const TALL = 2160;

const useful = (words: SheetWord[]) =>
  words.some((w) => /^resist/i.test(w.text)) || isDeath(words);
/** "Death Summary", or "Taken 592 Damage In 0.4 Seconds" */
const isDeath = (words: SheetWord[]) => {
  const has = (re: RegExp) => words.some((w) => re.test(w.text));
  return (
    has(/^damage$/i) &&
    ((has(/^death$/i) && has(/^summary$/i)) ||
      (has(/^taken$/i) && has(/^sec/i)))
  );
};

export function readSheet(
  img: RgbaImage,
  { page, line }: { page: ReadPage; line: ReadLine },
  game: boolean,
  /** "quick" looks only where the panel always is, "rest" skips that */
  part?: "quick" | "rest",
): SheetText {
  const tries: Array<{ part: RgbaImage; k: number }> = [];
  // a whole screen, also one pasted as a picture
  if (part !== "rest" && (game || img.width > img.height * 1.3)) {
    const k = Math.min(2, TALL / img.height);
    // a word missed at one size often shows at another
    for (const size of [k, k * 0.75]) {
      const quick = atOnce(img, size, page, line);
      if (quick) return quick;
    }
  }
  if (part === "quick") return { words: [], rows: [] };
  if (game) {
    // the panel opens on the left; the rest of the screen only costs time
    const k = Math.min(2, TALL / img.height);
    const half = Math.min(img.width, Math.round(img.height * 0.95));
    tries.push({ part: crop(img, 0, 0, half, img.height), k });
    tries.push({ part: img, k });
  } else {
    // a cut-out says nothing about the size of its letters
    const most = Math.sqrt(12e6 / (img.width * img.height));
    const sizes = img.height > 1300 ? [1, 1.6] : [2, 3, 1];
    const fit = [...new Set(sizes.map((k) => Math.min(k, most)))];
    tries.push(...fit.map((k) => ({ part: img, k })));
  }
  let best: SheetWord[] = [];
  for (const { part, k } of tries) {
    const clean = ocrPrep(grow(part, k), INK);
    const words = page(clean);
    // that one opens in the middle, so half the screen may cut it off
    if (part !== img && isDeath(words)) continue;
    if (isDeath(words)) return { words, rows: headline(clean, words, line) };
    if (useful(words)) {
      const top = topBox(part, words, k, line);
      if (top.length) return { words, rows: top };
      const rows = again(clean, words, line);
      if (rows.length < 4) {
        // a line that was missed often shows at another size
        const more = ocrPrep(grow(part, k * 1.35), INK);
        rows.push(...again(more, page(more), line));
      }
      return { words, rows };
    }
    if (words.length > best.length) best = words;
  }
  return { words: best, rows: [] };
}

/**
 * The game sizes its panel by the height of the screen, so the word above the
 * resistances has one place while the panel isn't scrolled. Looking there first
 * takes a fifth of the time; anything else is searched for as usual.
 */
const SPOT = { x: 0.12, y: 0.35, w: 0.38, h: 0.12 };
function atOnce(
  img: RgbaImage,
  k: number,
  page: ReadPage,
  line: ReadLine,
): SheetText | null {
  const tall = img.height;
  const x = Math.round(SPOT.x * tall);
  const y = Math.round(SPOT.y * tall);
  const w = Math.min(Math.round(SPOT.w * tall), img.width - x);
  const h = Math.round(SPOT.h * tall);
  if (w < h) return null;
  const words = page(ocrPrep(grow(crop(img, x, y, w, h), k), INK)).map((a) => ({
    ...a,
    x0: a.x0 + x * k,
    x1: a.x1 + x * k,
    y0: a.y0 + y * k,
    y1: a.y1 + y * k,
  }));
  const rows = topBox(img, words, k, line);
  // all four of them, or the long way may find more
  return CELLS.every((c) => rows.some((r) => c.name.test(r)))
    ? { words, rows }
    : null;
}

const grow = (img: RgbaImage, k: number) =>
  Math.abs(k - 1) < 0.05
    ? img
    : resize(img, Math.round(img.width * k), Math.round(img.height * k));

/** "Taken 592 Damage In 0.4 Seconds" once more: small numbers get lost on a page */
function headline(img: RgbaImage, words: SheetWord[], line: ReadLine) {
  const secs = words.find((w) => /^sec/i.test(w.text));
  if (!secs) return [];
  const row = words.filter(
    (w) =>
      (w.y0 + w.y1) / 2 > secs.y0 &&
      (w.y0 + w.y1) / 2 < secs.y1 &&
      w.x0 <= secs.x0,
  );
  const tall = secs.y1 - secs.y0;
  const x0 = Math.max(0, Math.round(Math.min(...row.map((w) => w.x0)) - tall));
  const x1 = Math.min(img.width, Math.round(secs.x1 + tall));
  const y0 = Math.max(0, Math.round(secs.y0 - tall / 2));
  const y1 = Math.min(img.height, Math.round(secs.y1 + tall / 2));
  return [line(crop(img, x0, y0, x1 - x0, y1 - y0))];
}

/**
 * The box near the top of the panel: "Fire 38% (38%)" beside "Cold 41% (41%)",
 * "Lightning" and "Chaos" below, under the word "Resistances". Places are
 * counted in widths of that word. Each cell is read at two sizes, so a slip in
 * one shows. Without the four names it is something else, like the heading of
 * the list further down.
 */
const CELLS = [
  { name: /^fire/i, x: -2.72, y: 0.54 },
  { name: /^c(?!h)[a-z]{2,4}\b/i, x: 0.73, y: 0.54 },
  { name: /^light?[a-z]+/i, x: -2.72, y: 1.25 },
  { name: /^cha[a-z]+/i, x: 0.73, y: 1.25 },
  // further up, and it stays there when the panel scrolls
  { name: /^level \d/i, x: -3.18, y: -3.74 },
];
/** Two rows above it, a number under its name */
const POOLS = [
  { says: "Life", name: /\blife\b/i, x: -2.74 },
  { says: "Energy Shield", name: /shield/i, x: -0.91 },
  { says: "Mana", name: /\bmana\b/i, x: 0.91 },
  { says: "Spirit", name: /spirit/i, x: 2.72 },
];
/** Beside the level and class, a number right of its name */
const ATTRS = [
  { says: "Strength", name: /trengt/i, y: -3.68 },
  { says: "Dexterity", name: /exterit/i, y: -3.39 },
  { says: "Intelligence", name: /tellig/i, y: -3.1 },
];
/** The number that at least three of five readings say, if any */
export function agreed(reads: string[]): string | undefined {
  const plain = reads.map((t) => t.replace(/[^\d\p{L}]/gu, ""));
  return plain.find(
    (t) => /^\d+$/.test(t) && plain.filter((x) => x === t).length >= 3,
  );
}
function topBox(
  img: RgbaImage,
  words: SheetWord[],
  k: number,
  line: ReadLine,
): string[] {
  for (const w of words.filter((w) => /^res[a-z]{6,9}s$/i.test(w.text))) {
    const wide = (w.x1 - w.x0) / k;
    const mid = [(w.x0 + w.x1) / 2 / k, (w.y0 + w.y1) / 2 / k];
    // letters about 34 high: at that size it reads best
    const sizesFor = (talls: number[]) =>
      talls.map((tall) => tall / (wide * 0.135));
    const sizes = sizesFor([34, 44]);
    const cellAt = (
      x: number,
      y: number,
      w: number,
      ink: Ink = INK,
      read = line,
      high = 0.28,
      at = sizes,
    ) => {
      const x0 = Math.max(0, Math.round(mid[0] + x * wide));
      const y0 = Math.max(0, Math.round(mid[1] + (y - high / 2) * wide));
      const x1 = Math.min(img.width, Math.round(x0 + w * wide));
      const y1 = Math.min(img.height, Math.round(y0 + high * wide));
      if (x1 - x0 < w * wide * 0.7 || y1 - y0 < 5) return [];
      const cut = crop(img, x0, y0, x1 - x0, y1 - y0);
      return at.map((s) => read(ocrPrep(grow(cut, s), ink)));
    };
    const rows: string[] = [];
    let named = 0;
    for (const cell of CELLS) {
      const read = cellAt(cell.x, cell.y, 2.45).filter((t) =>
        cell.name.test(t),
      );
      if (read.length && cell.y > 0) named++;
      rows.push(...read);
    }
    if (named < 3) continue;
    for (const { says, name, x } of POOLS) {
      if (!cellAt(x - 0.75, -2.05, 1.5).some((t) => name.test(t))) continue;
      const two = cellAt(x - 0.6, -1.76, 1.2);
      // one of them missed it: three more looks, and most of them decide
      const sure =
        new Set(two).size > 1
          ? agreed([
              ...two,
              ...cellAt(
                x - 0.6,
                -1.76,
                1.2,
                INK,
                line,
                0.28,
                sizesFor([29, 39, 50]),
              ),
            ])
          : undefined;
      rows.push(...(sure ? [sure, sure] : two).map((t) => `${says} ${t}`));
    }
    for (const { says, name, y } of ATTRS) {
      const isIt = (ink: Ink) =>
        cellAt(0.94, y, 1.25, ink).some((t) => name.test(t));
      if (!isIt(WHITE) && !isIt(INK)) continue;
      rows.push(
        ...cellAt(2.2, y, 0.8, WHITE, (img) => number(img, line), 0.3).map(
          (t) => `${says} ${t}`,
        ),
      );
    }
    return rows;
  }
  return [];
}

interface Blob {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  at: number[];
}
/** Patches of ink that hang together, without those that run off the edge */
function blobs({ width, height, data }: RgbaImage): Blob[] {
  const seen = new Uint8Array(width * height);
  const out: Blob[] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || data[start * 4] >= 128) continue;
    const b: Blob = { x0: width, x1: 0, y0: height, y1: 0, at: [start] };
    seen[start] = 1;
    for (const at of b.at) {
      const x = at % width;
      const y = (at - x) / width;
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x + 1);
      b.y0 = Math.min(b.y0, y);
      b.y1 = Math.max(b.y1, y + 1);
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        const next = ny * width + nx;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (seen[next] || data[next * 4] >= 128) continue;
        seen[next] = 1;
        b.at.push(next);
      }
    }
    // the frame around the bar, not a digit
    if (b.x0 > 0 && b.y0 > 0 && b.x1 < width && b.y1 < height) out.push(b);
  }
  return out.sort((a, b) => a.x0 - b.x0);
}

/**
 * A number on a clean page, digit by digit: "111" is read as "1" or as "m"
 * otherwise. A 1 is told by its shape, and the others are read without it.
 * Empty when what was read has more or fewer digits than the picture.
 */
export function number(img: RgbaImage, line: ReadLine): string {
  const { width, height, data } = img;
  const found = blobs(img);
  const most = Math.max(0, ...found.map((b) => b.y1 - b.y0));
  // scratches on the bar are far smaller
  const all = found
    .filter((b) => b.y1 - b.y0 > most * 0.6)
    .map((b) => {
      // a 5 is nearly as narrow, but only a 1 is a bare stem further down
      const tall = b.y1 - b.y0;
      const low = b.at.flatMap((at) => {
        const y = Math.floor(at / width) - b.y0;
        return y > tall * 0.45 && y < tall * 0.9 ? [at % width] : [];
      });
      const stem = Math.max(...low) - Math.min(...low) + 1;
      return { ...b, one: b.x1 - b.x0 < most * 0.55 && stem < most * 0.3 };
    });
  if (most < 10 || !all.length || all.length > 4) return "";
  const rest = all.filter((d) => !d.one);
  if (!rest.length) return "1".repeat(all.length);
  // the others side by side, with the room between them that digits have
  const gap = Math.round(most * 0.14);
  const wide = rest.reduce((n, d) => n + d.x1 - d.x0 + gap, most * 2);
  const out = new Uint8ClampedArray(wide * height * 4).fill(255);
  let left = most;
  for (const d of rest) {
    for (let y = d.y0; y < d.y1; y++)
      for (let x = d.x0; x < d.x1; x++) {
        const from = (y * width + x) * 4;
        out.set(data.slice(from, from + 4), (y * wide + left + x - d.x0) * 4);
      }
    left += d.x1 - d.x0 + gap;
  }
  const text = line({ width: wide, height, data: out }, true);
  if (text.length !== rest.length) return "";
  let next = 0;
  return all.map((d) => (d.one ? "1" : text[next++])).join("");
}

/** A row on its own is read in another way, so what one misses the other may see */
function again(img: RgbaImage, words: SheetWord[], line: ReadLine): string[] {
  return words
    .filter((w) => /^resistance$/i.test(w.text))
    .slice(0, 12)
    .map((w) => {
      const tall = w.y1 - w.y0;
      const mid = (w.y0 + w.y1) / 2;
      const near = words.filter(
        (x) => (x.y0 + x.y1) / 2 > w.y0 && (x.y0 + x.y1) / 2 < w.y1,
      );
      // from the element's name to the end of the row, or as far as one can be
      const x0 = Math.max(0, w.x0 - tall * 7);
      const x1 = Math.min(
        img.width,
        Math.max(w.x1 + tall * 14, ...near.map((x) => x.x1)) + tall,
      );
      const y0 = Math.max(0, Math.round(mid - tall));
      const y1 = Math.min(img.height, Math.round(mid + tall));
      return line(crop(img, Math.round(x0), y0, Math.round(x1 - x0), y1 - y0));
    });
}
