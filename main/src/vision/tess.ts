import fs from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { RgbaImage } from "./picture";

/** Reads one line of black text on white */
export type ReadLine = (img: RgbaImage) => string;

/** Tesseract, from the files in `dir` */
export async function createReader(dir: string): Promise<ReadLine> {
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
  api.SetVariable(
    "tessedit_char_whitelist",
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'(),:-% ",
  );

  return (img) => {
    const n = img.width * img.height;
    const head = Buffer.from(`P5\n${img.width} ${img.height}\n255\n`);
    const file = new Uint8Array(head.length + n);
    file.set(head);
    for (let i = 0; i < n; i++) file[head.length + i] = img.data[i * 4];
    tess.FS.writeFile("/input", file);
    if (api.SetImageFile(1, 0) === 1) return "";
    api.Recognize(null);
    return String(api.GetUTF8Text() ?? "")
      .replace(/\s+/g, " ")
      .trim();
  };
}
