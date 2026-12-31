// The game's pictures of passive points. Path of Building keeps them on GitHub
// as two sheets with one picture per layer; the tree page loads them the first
// time it needs one (about 5 MB together), and nothing is kept in the app.
import { shallowRef, triggerRef } from "vue";
import { decompress } from "fzstd";
import { pictures } from "./art";

interface Index {
  from: string;
  sheets: string[];
  /** point: sheet, layer */
  nodes: Record<string, [number, number]>;
}
/** One BC1 picture as RGBA */
export function bc1(data: Uint8Array, at: number, size: number) {
  const out = new Uint8ClampedArray(size * size * 4);
  const view = new DataView(data.buffer, data.byteOffset);
  const c = new Uint8Array(16);
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4, at += 8) {
      const a = view.getUint16(at, true);
      const b = view.getUint16(at + 2, true);
      const bits = view.getUint32(at + 4, true);
      for (const [i, v] of [a, b].entries()) {
        c[i * 4] = ((v >> 11) * 255) / 31;
        c[i * 4 + 1] = (((v >> 5) & 63) * 255) / 63;
        c[i * 4 + 2] = ((v & 31) * 255) / 31;
        c[i * 4 + 3] = 255;
      }
      for (let i = 0; i < 3; i++) {
        c[8 + i] = a > b ? (2 * c[i] + c[4 + i]) / 3 : (c[i] + c[4 + i]) / 2;
        c[12 + i] = a > b ? (c[i] + 2 * c[4 + i]) / 3 : 0;
      }
      c[11] = 255;
      c[15] = a > b ? 255 : 0;
      for (let p = 0; p < 16; p++) {
        const from = ((bits >>> (p * 2)) & 3) * 4;
        const to = ((y + (p >> 2)) * size + x + (p & 3)) * 4;
        for (let i = 0; i < 4; i++) out[to + i] = c[from + i];
      }
    }
  }
  return out;
}

export interface Sheet {
  data: Uint8Array;
  size: number;
  layers: number;
  /** bytes from one layer to the next, its smaller copies included */
  step: number;
}
const HEAD = 148;
export function openSheet(packed: Uint8Array): Sheet {
  const data = decompress(packed);
  const view = new DataView(data.buffer, data.byteOffset);
  const size = view.getUint32(16, true);
  const layers = view.getUint32(140, true);
  const step = (data.length - HEAD) / layers;
  // 71: BC1, the only kind these two sheets have
  if (view.getUint32(128, true) !== 71 || step < (size * size) / 2)
    throw new Error("Not a sheet this app can read");
  return { data, size, layers, step };
}

const index = shallowRef<Index>();
const sheets = shallowRef<Array<Sheet | undefined>>([]);
const drawn = new Map<string, HTMLCanvasElement>();
let asked = false;
async function load() {
  const res = await fetch(
    `${import.meta.env.BASE_URL}data/gloam/tree-art.json`,
  );
  const found = (await res.json()) as Index;
  index.value = found;
  await Promise.all(
    found.sheets.map(async (name, i) => {
      const file = await fetch(found.from + name, {
        referrerPolicy: "no-referrer",
      });
      if (!file.ok) throw new Error(`Tree pictures: ${file.status}`);
      sheets.value[i] = openSheet(new Uint8Array(await file.arrayBuffer()));
      triggerRef(sheets);
    }),
  );
}

/** The picture of a passive point, once it is there. Reading it starts the load. */
export function passiveArt(id: number): HTMLCanvasElement | null {
  if (!pictures.value) return null;
  if (!asked) {
    asked = true;
    // the page still works without them, and tries again on the next visit
    load().catch((e) => {
      console.warn(e);
      setTimeout(() => (asked = false), 60_000);
    });
  }
  const at = index.value?.nodes[id];
  const sheet = at && sheets.value[at[0]];
  if (!sheet || at[1] >= sheet.layers) return null;
  const key = at.join();
  let el = drawn.get(key);
  if (!el) {
    el = document.createElement("canvas");
    el.width = el.height = sheet.size;
    el.getContext("2d")!.putImageData(
      new ImageData(
        bc1(sheet.data, HEAD + at[1] * sheet.step, sheet.size),
        sheet.size,
      ),
      0,
      0,
    );
    drawn.set(key, el);
  }
  return el;
}
/** changes when more pictures are there */
export const passiveSheets = sheets;
