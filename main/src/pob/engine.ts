// Path of Building's own damage engine, run in the app. It is written in Lua, so
// Lua comes along as WebAssembly (main/pob, made by tools/pob). It reads its files
// from one packed file, and has no way to reach the disk or the internet.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import createLua from "../../pob/lua.js";
import type { EngineAnswer, EngineAsk } from "../../../ipc/engine";
import { actPenalty, PENALTY_LEVEL } from "../../../ipc/engine";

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

/** What the campaign gives everyone, as nodes of the passive tree, and the name
 * that older versions of Path of Building keep each under in the settings */
const CAMPAIGN: Array<[node: number, name: string]> = [
  [34570, "ClearfellBeira"],
  [46213, "FreythornKing In The Mists"],
  [17386, "Ogham ManorCandlemass"],
  [49308, "Sisters of Garukhan Shrine"],
  [14354, "Azak BogIgnagduk"],
  [49123, "MachinariumBlackjaw"],
  [9654, "Eye of HinekoraSilent Hall"],
  [48343, "Khari CrossingMolten Shrine"],
  [55625, "Kriar VillageLythara"],
];
/** by then the campaign is over */
const FINISHED = 65;
/** The version of the passive tree in use, "1_0" */
export function treeOf(xml: string): string | undefined {
  const at = Number(xml.match(/<Tree\b[^>]*\bactiveSpec="(\d+)"/)?.[1] ?? 1);
  const specs = xml.match(/<Spec\b[^>]*>/g) ?? [];
  return (specs[at - 1] ?? specs[0])?.match(/\btreeVersion="([^"]*)"/)?.[1];
}

/**
 * Many codes say nothing of the campaign's bonuses, or that none was taken. The
 * engine would then count 10% less of three resistances and 100 less spirit.
 */
export function withCampaign(xml: string): string {
  const level = Number(/<Build\b[^>]*\blevel="(\d+)"/.exec(xml)?.[1]);
  if (!(level >= FINISHED)) return inCampaign(xml, level);
  const off = [...xml.matchAll(/<Input\b[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => /boolean="false"/.test(tag));
  const skipped = CAMPAIGN.filter(([, name]) =>
    off.some((tag) => tag.includes(`${name}"`)),
  );
  // all of them switched off is a site that didn't know, not a choice
  const add =
    skipped.length === CAMPAIGN.length
      ? CAMPAIGN
      : CAMPAIGN.filter((c) => !skipped.includes(c));
  return xml.replace(/(<Spec\b[^>]*\snodes=")([^"]*)"/g, (all, head, nodes) => {
    const own = new Set(nodes.split(",").map(Number));
    return !nodes || CAMPAIGN.some(([n]) => own.has(n))
      ? all
      : `${head}${[nodes, ...add.map(([n]) => n)].join(",")}"`;
  });
}

/**
 * A code for a character still in the campaign that names no resistance penalty
 * was left at Path of Building's default, the endgame's 60%. Count the one for
 * its act instead, as the game does.
 */
function inCampaign(xml: string, level: number): string {
  if (
    !(level < PENALTY_LEVEL) ||
    /<Input\b[^>]*name="resistancePenalty"/.test(xml)
  )
    return xml;
  const input = `<Input name="resistancePenalty" number="${actPenalty(level)}"/>`;
  return /<ConfigSet\b/.test(xml)
    ? xml.replace(/(<ConfigSet\b[^>]*[^/]>)/g, `$1${input}`)
    : xml.replace(/(<Config\b[^>]*[^/]>)/, `$1${input}`);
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
