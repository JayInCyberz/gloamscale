import fs from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { fromBgra } from "../../../main/src/vision/read-screen";

/** An 8-bit PNG as the game window's picture: blue, green, red, alpha */
export function picture(name: string) {
  const file = fs.readFileSync(path.join(__dirname, "screens", name));
  const parts: Buffer[] = [];
  let [w, h, kind] = [0, 0, 0];
  let colours = Buffer.alloc(0);
  for (let p = 8; p < file.length;) {
    const n = file.readUInt32BE(p);
    const type = file.toString("latin1", p + 4, p + 8);
    const d = file.subarray(p + 8, p + 8 + n);
    if (type === "IHDR")
      [w, h, kind] = [d.readUInt32BE(0), d.readUInt32BE(4), d[9]];
    if (type === "PLTE") colours = d;
    if (type === "IDAT") parts.push(d);
    p += n + 12;
  }
  const per = kind === 3 ? 1 : 3;
  const raw = inflateSync(Buffer.concat(parts));
  const wide = w * per;
  const out = new Uint8Array(w * h * 4);
  let above = new Uint8Array(wide);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (wide + 1)];
    const row = new Uint8Array(
      raw.subarray(y * (wide + 1) + 1, (y + 1) * (wide + 1)),
    );
    for (let i = 0; i < wide; i++) {
      const a = i >= per ? row[i - per] : 0;
      const b = above[i];
      const c = i >= per ? above[i - per] : 0;
      const [pa, pb, pc] = [
        Math.abs(b - c),
        Math.abs(a - c),
        Math.abs(a + b - 2 * c),
      ];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      row[i] += [0, a, b, (a + b) >> 1, paeth][filter];
    }
    for (let x = 0; x < w; x++) {
      for (let k = 0; k < 3; k++) {
        out[(y * w + x) * 4 + 2 - k] =
          kind === 3 ? colours[row[x] * 3 + k] : row[x * 3 + k];
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
    above = row;
  }
  return fromBgra(out, w, h);
}
