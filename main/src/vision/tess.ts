import fs from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { SheetWord } from "../../../ipc/types";
import type { RgbaImage } from "./picture";

/** Reads one line of black text on white; `digits`: a number and nothing else */
export type ReadLine = (img: RgbaImage, digits?: boolean) => string;

/** Finds and reads the words on a whole page of black text on white */
export type ReadPage = (img: RgbaImage) => SheetWord[];

export const createReader = async (dir: string): Promise<ReadLine> =>
  (await openTess(dir)).line;

const LETTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'(),:-% ";

/** Tesseract, from the files in `dir` */
export async function openTess(
  dir: string,
): Promise<{ line: ReadLine; page: ReadPage }> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const load = require(path.join(dir, "tesseract-core-simd-lstm.js"));
  const tess = await load({
    wasmBinary: await fs.readFile(
      path.join(dir, "tesseract-core-simd-lstm.wasm"),
    ),
    // it warns about every small picture
    print: () => {},
    printErr: () => {},
  });
  tess.FS.writeFile(
    "eng.traineddata",
    gunzipSync(await fs.readFile(path.join(dir, "eng.traineddata.gz"))),
  );
  const api = new tess.TessBaseAPI();
  if (api.Init(null, "eng", 1)) throw new Error("Tesseract didn't start");
  api.SetVariable("tessedit_pageseg_mode", "7");
  api.SetVariable("user_defined_dpi", "300");
  // names only: no guessing at brackets and currency signs
  const only = (letters: string) =>
    api.SetVariable("tessedit_char_whitelist", letters);
  only(LETTERS);

  const look = (img: RgbaImage) => {
    const n = img.width * img.height;
    const head = Buffer.from(`P5\n${img.width} ${img.height}\n255\n`);
    const file = new Uint8Array(head.length + n);
    file.set(head);
    for (let i = 0; i < n; i++) file[head.length + i] = img.data[i * 4];
    tess.FS.writeFile("/input", file);
    if (api.SetImageFile(1, 0) === 1) return false;
    api.Recognize(null);
    return true;
  };
  const line: ReadLine = (img, digits) => {
    // "111" passes for an "m" otherwise
    if (digits) only("0123456789");
    const text = look(img) ? String(api.GetUTF8Text() ?? "") : "";
    if (digits) only(LETTERS);
    return text.replace(/\s+/g, " ").trim();
  };
  const page: ReadPage = (img) => {
    // text anywhere, in no order
    api.SetVariable("tessedit_pageseg_mode", "11");
    try {
      if (!look(img)) return [];
      const rows = String(api.GetTSVText(0) ?? "").split("\n");
      return rows.flatMap((row) => {
        const c = row.split("\t");
        const text = (c[11] ?? "").trim();
        if (c[0] !== "5" || !text || Number(c[10]) < 20) return [];
        const [x, y, w, h] = c.slice(6, 10).map(Number);
        return [{ text, x0: x, y0: y, x1: x + w, y1: y + h }];
      });
    } finally {
      api.SetVariable("tessedit_pageseg_mode", "7");
    }
  };
  return { line, page };
}
