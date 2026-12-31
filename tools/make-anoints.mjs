// Which three Liquid Emotions put which passive point on an amulet. Run it after
// tools/make-tree.py and tools/pob/make-pob.mjs, which it reads from.
//
//   node tools/make-anoints.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.join(import.meta.dirname, "..");
const LIQUIDS = [
  "Diluted Liquid Ire",
  "Diluted Liquid Guilt",
  "Diluted Liquid Greed",
  "Liquid Paranoia",
  "Liquid Envy",
  "Liquid Disgust",
  "Liquid Despair",
  "Concentrated Liquid Fear",
  "Concentrated Liquid Suffering",
  "Concentrated Liquid Isolation",
  "Potent Liquid Contempt",
  "Potent Liquid Ferocity",
  "Potent Liquid Melancholy",
];
const all = zlib.brotliDecompressSync(
  fs.readFileSync(path.join(root, "main/pob/engine.br")),
);
let at = 4 + all.readUInt32LE(0);
let lua = "";
for (const [name, size] of JSON.parse(all.toString("utf8", 4, at)).files) {
  if (/^TreeData\/.*\/tree\.lua$/.test(name))
    lua = all.toString("utf8", at, at + size);
  at += size;
}
const file = (name) => path.join(root, "renderer/public/data/gloam", name);
const nodes = new Map(
  JSON.parse(fs.readFileSync(file("passive-tree.json"), "utf8")).nodes.map(
    (n) => [n.i, n],
  ),
);
const rows = [];
for (const [, id, body] of lua.matchAll(
  /\n\t\t\[(\d+)\]=\{\n([\s\S]*?)\n\t\t\}/g,
)) {
  const recipe = /\brecipe=\{([\s\S]*?)\}/.exec(body)?.[1];
  const node = nodes.get(Number(id));
  if (!recipe || !node?.s) continue;
  const three = [...recipe.matchAll(/"(\w+)"/g)].map(([, word]) =>
    LIQUIDS.findIndex((l) => l.endsWith(` ${word}`)),
  );
  if (three.length !== 3 || three.includes(-1))
    throw new Error(`${node.n}: an emotion this script doesn't know`);
  rows.push([node.i, node.n, three, node.s]);
}
rows.sort((a, b) => a[1].localeCompare(b[1]));
fs.writeFileSync(
  file("anoints.json"),
  `${JSON.stringify({ liquids: LIQUIDS, rows })}\n`,
);
console.log(rows.length, "points");
