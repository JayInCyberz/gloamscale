// Path of Building's own damage engine, run in the app. It is written in Lua, so
// Lua comes along as WebAssembly (main/pob, made by tools/pob). It reads its files
// from one packed file, and has no way to reach the disk or the internet.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import createLua from "../../pob/lua.js";
import type { EngineAnswer, EngineAsk } from "../../../ipc/engine";

interface Lua {
  HEAPU8: Uint8Array;
  _malloc: (size: number) => number;
  _start: () => void;
  _file: (name: number, data: number, size: number) => void;
  _run: (code: number, cs: number, arg: number, as: number) => number;
  _result: () => number;
  _size: () => number;
}

export interface Engine {
  /** "a1b2c3d 2026-12-30": the Path of Building it was made from */
  from: string;
  ask: <A extends EngineAsk>(a: A) => EngineAnswer<A>;
}

/** What a Path of Building code holds. The page has checked it on import. */
export function xmlOf(code: string): string {
  if (code.trimStart().startsWith("<")) return code;
  const bytes = Buffer.from(code.replace(/\s+/g, ""), "base64url");
  // a normal build is well under 1 MB; stops a hostile code from filling memory
  return zlib
    .inflateSync(bytes, { maxOutputLength: 20_000_000 })
    .toString("utf8");
}

export async function openEngine(dir: string): Promise<Engine> {
  const all = zlib.brotliDecompressSync(
    fs.readFileSync(path.join(dir, "engine.br")),
  );
  const start = 4 + all.readUInt32LE(0);
  const head = JSON.parse(all.toString("utf8", 4, start)) as {
    from: string;
    files: Array<[string, number]>;
  };
  const lua = (await createLua({
    wasmBinary: fs.readFileSync(path.join(dir, "lua.wasm")),
    print() {},
    printErr() {},
  })) as Lua;

  /** Lua frees what it is given */
  const give = (bytes: Uint8Array) => {
    const at = lua._malloc(bytes.length + 1);
    if (!at) throw new Error("Not enough memory");
    // the heap can have moved, so look it up again each time
    lua.HEAPU8.set(bytes, at);
    lua.HEAPU8[at + bytes.length] = 0;
    return at;
  };
  const run = (code: string, arg = "") => {
    const [c, a] = [Buffer.from(code), Buffer.from(arg)];
    const bad = lua._run(give(c), c.length, give(a), a.length);
    const at = lua._result();
    const text = Buffer.from(
      lua.HEAPU8.subarray(at, at + lua._size()),
    ).toString("utf8");
    if (bad) throw new Error(text);
    return text;
  };

  lua._start();
  let at = start;
  for (const [name, size] of head.files) {
    lua._file(give(Buffer.from(name)), give(all.subarray(at, at + size)), size);
    at += size;
  }
  run('assert(load(FILES["gloam/prelude.lua"], "@prelude"))() return ""');
  run('dofile("HeadlessWrapper.lua") return ""');
  run('dofile("gloam/bridge.lua") return ""');
  return {
    from: head.from,
    ask: (a) => JSON.parse(run("return ASK(...)", JSON.stringify(a))),
  };
}
