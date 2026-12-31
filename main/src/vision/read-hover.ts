// The item under the cursor, for windows that show pictures without names, such
// as the Favours of a Ritual. Its tooltip holds the name, and the number under
// the picture is what it costs. Only the part around the cursor is looked at.
import type { ScreenLabel, SheetWord } from "../../../ipc/types";
import { crop, ocrPrep, resize, type RgbaImage } from "./picture";
import type { ReadPage } from "./tess";

/** Light text on a dark tooltip */
export const INK = { channel: "max", lo: 60, hi: 200 } as const;
const TALL = 1900;

export interface Point {
  x: number;
  y: number;
}

/** `at`: the cursor in the game window, 0 to 1 */
export function readHover(
  img: RgbaImage,
  at: Point,
  page: ReadPage,
): { labels: ScreenLabel[]; cost: number | null } {
  const { width: W, height: H } = img;
  const cx = at.x * W;
  const cy = at.y * H;
  const x0 = Math.max(0, Math.round(cx - H * 0.62));
  const x1 = Math.min(W, Math.round(cx + H * 0.62));
  const y0 = Math.max(0, Math.round(cy - H * 0.65));
  const y1 = Math.min(H, Math.round(cy + H * 0.4));
  if (x1 - x0 < 40 || y1 - y0 < 40) return { labels: [], cost: null };
  const part = crop(img, x0, y0, x1 - x0, y1 - y0);
  const k = Math.max(1, Math.min(2.4, TALL / H));
  const big =
    k === 1
      ? part
      : resize(part, Math.round(part.width * k), Math.round(part.height * k));
  const words = page(ocrPrep(big, INK)).map((w) => ({
    text: w.text,
    x0: x0 + w.x0 / k,
    x1: x0 + w.x1 / k,
    y0: y0 + w.y0 / k,
    y1: y0 + w.y1 / k,
  }));
  return {
    labels: toLines(words).map((l) => ({
      ...l,
      x0: l.x0 / W,
      x1: l.x1 / W,
      y0: l.y0 / H,
      y1: l.y1 / H,
    })),
    cost: costUnder(words, cx, cy, H) ?? lookAgain(img, cx, cy, page),
  };
}

/** Small numbers are often missed on a full page, so read their place alone */
function lookAgain(img: RgbaImage, cx: number, cy: number, page: ReadPage) {
  const H = img.height;
  const x0 = Math.max(0, Math.round(cx - H * 0.05));
  const y0 = Math.round(cy + H * 0.02);
  const w = Math.min(img.width - x0, Math.round(H * 0.1));
  const h = Math.min(H - y0, Math.round(H * 0.08));
  if (w < 20 || h < 12) return null;
  for (const tall of [260, 400]) {
    const k = Math.min(6, tall / h);
    const strip = resize(
      crop(img, x0, y0, w, h),
      Math.round(w * k),
      Math.round(h * k),
    );
    const words = page(ocrPrep(strip, INK)).map((v) => ({
      text: v.text,
      x0: x0 + v.x0 / k,
      x1: x0 + v.x1 / k,
      y0: y0 + v.y0 / k,
      y1: y0 + v.y1 / k,
    }));
    const cost = costUnder(words, cx, cy, H);
    if (cost != null) return cost;
  }
  return null;
}

/** Words side by side make a line, unless a wide gap lies between them */
export function toLines(words: SheetWord[]): SheetWord[] {
  const lines: SheetWord[] = [];
  for (const w of [...words].sort((a, b) => a.x0 - b.x0)) {
    const mid = (w.y0 + w.y1) / 2;
    const tall = w.y1 - w.y0;
    const line = lines.find(
      (l) =>
        mid > l.y0 &&
        mid < l.y1 &&
        w.x0 - l.x1 < Math.max(tall, l.y1 - l.y0) * 1.2,
    );
    if (line) {
      line.text += ` ${w.text}`;
      line.x1 = Math.max(line.x1, w.x1);
      line.y0 = Math.min(line.y0, w.y0);
      line.y1 = Math.max(line.y1, w.y1);
    } else lines.push({ ...w });
  }
  return lines.sort((a, b) => a.y0 - b.y0);
}

/** The nearest number straight below the cursor */
export function costUnder(
  words: SheetWord[],
  cx: number,
  cy: number,
  tall: number,
): number | null {
  // a pile on the floor, not a cost
  const gold = words.filter((w) => /^gold$/i.test(w.text));
  const near = words
    .filter(
      (w) => !gold.some((g) => g.y0 < w.y1 && g.y1 > w.y0 && g.x0 >= w.x1),
    )
    .filter(
      (w) => /^\d{1,3}([,.]?\d{3})*$/.test(w.text) || /^\d+$/.test(w.text),
    )
    .map((w) => ({
      n: Number(w.text.replace(/\D/g, "")),
      dx: Math.abs((w.x0 + w.x1) / 2 - cx),
      dy: (w.y0 + w.y1) / 2 - cy,
    }))
    .filter(
      (w) => w.n >= 20 && w.dx < tall * 0.04 && w.dy > 0 && w.dy < tall * 0.1,
    )
    .sort((a, b) => a.dy - b.dy);
  return near[0]?.n ?? null;
}
