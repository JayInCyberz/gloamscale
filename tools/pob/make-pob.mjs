// Packs Path of Building's damage engine for the app (MIT, its license goes along).
//
//   git clone --depth 1 https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2
//   node tools/pob/make-pob.mjs PathOfBuilding-PoE2
//
// For a folder that isn't a clone, give its commit and day too: "fcd1c18 2027-01-01".
// Without the folder only our own Lua (bridge.lua, prelude.lua) is put in anew,
// into the engine that is there. Writes main/pob/engine.br. Run it again after each patch, then run
// renderer/specs/gloam/engine.test.ts, which compares it with known numbers.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { plain } from "./lua-plain.mjs";

const here = import.meta.dirname;
const pob = process.argv[2];
const out = path.join(here, "../../main/pob");
const OURS = ["prelude.lua", "bridge.lua"];

/** the packed file: a list of names and sizes, then the files one after another */
function pack(from, tree, files) {
  const head = Buffer.from(
    JSON.stringify({ from, tree, files: files.map(([n, b]) => [n, b.length]) }),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const all = Buffer.concat([size, head, ...files.map(([, b]) => b)]);
  const packed = zlib.brotliCompressSync(all, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_LGWIN]: 24,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: all.length,
    },
  });
  fs.writeFileSync(path.join(out, "engine.br"), packed);
  console.log(
    `${(all.length / 1e6).toFixed(1)} MB, packed ${(packed.length / 1e6).toFixed(1)} MB`,
  );
}
const ours = () =>
  OURS.map((f) => [`gloam/${f}`, fs.readFileSync(path.join(here, f))]);

if (!pob) {
  const all = zlib.brotliDecompressSync(
    fs.readFileSync(path.join(out, "engine.br")),
  );
  let at = 4 + all.readUInt32LE(0);
  const head = JSON.parse(all.toString("utf8", 4, at));
  const mine = new Map(ours());
  const files = head.files.map(([name, size]) => {
    const was = all.subarray(at, (at += size));
    return [name, mine.get(name) ?? was];
  });
  pack(head.from, head.tree, files);
  process.exit();
}

const trees = fs
  .readdirSync(path.join(pob, "src/TreeData"))
  .filter((d) => /^\d+_\d+$/.test(d))
  .sort(
    (a, b) => parseFloat(a.replace("_", ".")) - parseFloat(b.replace("_", ".")),
  );
const tree = trees[trees.length - 1];

/** what no calculation reads: pictures, the texts of tooltips, older trees */
const skip = (f) =>
  !f.endsWith(".lua") ||
  /^(Export|Assets)\/|^Data\/StatDescriptions\//.test(f) ||
  (f.startsWith("TreeData/") && f !== `TreeData/${tree}/tree.lua`) ||
  /^lua\/(socket|sha1\/lua53)/.test(f);

const files = [];
let changed = 0;
function add(root, pre) {
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(root, dir), {
      withFileTypes: true,
    })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else if (!skip(pre + rel)) {
        const was = fs.readFileSync(path.join(root, rel), "latin1");
        let now = plain(was, rel);
        // it shuts itself off from the globals it uses
        if (rel === "dkjson.lua")
          now = now.replace(/^local _ENV = nil.*$/m, "");
        if (now !== was) changed += 1;
        files.push([pre + rel, Buffer.from(now, "latin1")]);
      }
    }
  };
  walk(".");
}
add(path.join(pob, "src"), "");
add(path.join(pob, "runtime/lua"), "lua/");
files.push(...ours());
files.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const commit =
  process.argv[3] ??
  execFileSync("git", ["-C", pob, "log", "-1", "--format=%h %cs"], {
    encoding: "utf8",
  }).trim();
pack(commit, tree, files);
fs.copyFileSync(
  path.join(pob, "LICENSE.md"),
  path.join(out, "LICENSE-PathOfBuilding.txt"),
);
console.log(
  `${files.length} files, ${changed} rewritten, tree ${tree}, ${commit}`,
);
