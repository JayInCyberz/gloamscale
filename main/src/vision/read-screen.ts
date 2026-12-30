// One picture of the game in, item names and where they stand out. Runs once
// per key press, in a worker, and keeps nothing.
import type { ScreenLabel, ScreenRead } from "../../../ipc/types";
import { findLabels, labelText } from "./labels";
import { crop, ocrPrep, resize, type RgbaImage } from "./picture";
import { findList, type Row } from "./remnant-rows";
import { readRunes, type RowRunes } from "./runes";
import { readHover, type Point } from "./read-hover";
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

/** A name, not the scraps found in a window's frame */
const isName = (text: string) => {
  const letters = text.replace(/[^A-Za-z]/g, "").length;
  return letters >= 5 && letters >= text.length * 0.7;
};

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
  const isList = panel.filter((l) => l.runes?.length).length > 0;
  const labels = isList ? panel : readGround(img, read);
  // a tooltip's title can pass for a label, so with few names look closer
  const names = labels.filter((l) => isName(l.text)).length;
  if (hover?.at && !isList && names <= 2) {
    const got = readHover(full, hover.at, hover.page);
    const tooltip = got.labels.some((l) => TOOLTIP.test(l.text));
    if (got.labels.length && (!names || tooltip || got.cost != null)) {
      return { kind: "hover", ...got };
    }
  }
  return {
    kind: isList ? "remnant" : "ground",
    labels: labels.map((l) => ({
      ...l,
      x0: l.x0 / img.width,
      x1: l.x1 / img.width,
      y0: l.y0 / img.height,
      y1: l.y1 / img.height,
    })),
  };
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
  return scaled(ocrPrep(crop(img, x0, y0, x1 - x0, y1 - y0)), 64, false);
}

function readGround(img: RgbaImage, read: ReadLine): ScreenLabel[] {
  return findLabels(img)
    .slice(0, 80)
    .map((l) => ({
      x0: l.x0,
      x1: l.x1,
      y0: l.y0,
      y1: l.y1,
      text: read(scaled(labelText(img, l), 48, true)),
      ink: l.ink,
      back: l.back,
    }));
}

/** Text of this height is read best */
function scaled(img: RgbaImage, to: number, shrink: boolean) {
  const k = Math.min(3, to / img.height);
  if (Math.abs(k - 1) < 0.05 || (k < 1 && !shrink)) return img;
  return resize(img, Math.round(img.width * k), Math.round(img.height * k));
}
