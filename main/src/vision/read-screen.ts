// One picture of the game in; out come the rewards of an open Remnant list, the
// item under the cursor in a window, or your Sales History. What lies on the floor is left alone.
// Runs once per key press, in a worker, and keeps nothing.
import type { ScreenLabel, ScreenRead } from "../../../ipc/types";
import { crop, ocrPrep, resize, type RgbaImage } from "./picture";
import { findList, type Row } from "./remnant-rows";
import { readRunes, type RowRunes } from "./runes";
import { INK, readHover, toLines, type Point } from "./read-hover";
import type { ReadLine, ReadPage } from "./tess";

/** Bigger pictures are made smaller first: it reads as well, and faster */
const TALL = 1440;
/** Letters in smaller ones are too thin to read */
const SMALL = 1000;

const rescale = (h: number) =>
  h > TALL * 1.1 ? TALL / h : h < SMALL ? 1200 / h : 1;

export function fromBgra(
  data: Uint8Array,
  width: number,
  height: number,
): RgbaImage {
  for (let i = 0; i < data.length; i += 4) {
    const b = data[i];
    data[i] = data[i + 2];
    data[i + 2] = b;
  }
  return { width, height, data };
}

/** Words that only an open tooltip has */
const TOOLTIP =
  /stack size|item level|right click|requires|uses remaining|limited to/i;

/** The lines of the tooltip and no others: a screen also shows people's chat */
export function tooltipLines(labels: ScreenLabel[]): string[] {
  const at = labels.find((l) => TOOLTIP.test(l.text));
  if (!at) return [];
  const mid = (at.x0 + at.x1) / 2;
  return labels
    .filter(
      (l) => l.y0 <= at.y1 && l.y0 > at.y0 - 0.12 && l.x0 < mid && l.x1 > mid,
    )
    .slice(-6)
    .map((l) => l.text.slice(0, 60));
}

export function readScreen(
  full: RgbaImage,
  read: ReadLine,
  hover?: { page: ReadPage; at: Point | null },
): ScreenRead {
  const k = rescale(full.height);
  const img =
    k === 1
      ? full
      : resize(full, Math.round(full.width * k), Math.round(full.height * k));
  const { rows } = findList(img);
  const panel = rows.length ? readPanel(img, rows, read) : [];
  // other plain boxes can pass for a list, but they hold no names
  if (panel.some((l) => l.runes?.length)) {
    return {
      kind: "remnant",
      labels: panel.map((l) => ({
        ...l,
        x0: l.x0 / img.width,
        x1: l.x1 / img.width,
        y0: l.y0 / img.height,
        y1: l.y1 / img.height,
      })),
    };
  }
  if (!hover) return { kind: "none", labels: [] };
  const got = hover.at && readHover(full, hover.at, hover.page);
  const titled = got?.labels.some(isSales);
  if (got && !titled && got.labels.some((l) => TOOLTIP.test(l.text))) {
    return { kind: "hover", ...got };
  }
  const labels = readAll(full, hover.page);
  if (titled || labels.some(isSales)) return { kind: "sales", labels };
  // the names of drops have neither a tooltip nor a price in Tribute
  if (got?.labels.length && got.cost != null) return { kind: "hover", ...got };
  return { kind: "none", labels: [], rest: labels };
}

const isSales = (l: ScreenLabel) => /\bsales?\s*h[il1]st[o0]ry\b/i.test(l.text);

/** Every line on the screen, for the list of what you sold */
function readAll(full: RgbaImage, page: ReadPage): ScreenLabel[] {
  const { width: W, height: H } = full;
  const k = H > 1900 ? 1900 / H : H < 1400 ? 1500 / H : 1;
  const img =
    k === 1 ? full : resize(full, Math.round(W * k), Math.round(H * k));
  return toLines(page(ocrPrep(img, INK))).map((l) => ({
    text: l.text,
    x0: l.x0 / img.width,
    x1: l.x1 / img.width,
    y0: l.y0 / img.height,
    y1: l.y1 / img.height,
  }));
}

function readPanel(img: RgbaImage, rows: Row[], read: ReadLine): ScreenLabel[] {
  const runes = readRunes(img, rows);
  return rows.map((row, i) => ({
    x0: row.x0,
    x1: row.x1,
    y0: row.y0,
    y1: row.y1,
    text: read(rowText(img, row, runes[i])),
    runes: runes[i].runes,
  }));
}

function rowText(img: RgbaImage, row: Row, { end }: RowRunes) {
  const pad = Math.round(img.height * 0.008);
  const x0 = Math.max(row.x0, row.textX0 - pad, Math.round(end));
  const x1 = Math.max(x0 + 8, row.x1 - Math.round(img.height * 0.004));
  const y0 = Math.max(row.y0, row.textY0 - pad);
  const y1 = Math.min(row.y1, row.textY1 + pad);
  return scaled(ocrPrep(crop(img, x0, y0, x1 - x0, y1 - y0)), 64);
}

/** Text of this height is read best */
function scaled(img: RgbaImage, to: number) {
  const k = Math.min(3, to / img.height);
  if (k < 1.05) return img;
  return resize(img, Math.round(img.width * k), Math.round(img.height * k));
}
